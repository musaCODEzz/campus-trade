import os
import re
from decimal import Decimal
import requests
from django.db.models import Q
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from payments_app.models import MpesaTransaction
from payments_app.mpesa import format_kenyan_phone, initiate_stk_push
from products_app.models import CartItem, Product
from products_app.serializers import ProductSerializer


CATEGORY_SYNONYMS = {
    'textbooks': ['textbook', 'textbooks', 'book', 'books', 'notes', 'calculus', 'clrs', 'algorithm', 'algorithms', 'log', 'table', 'math', 'study', 'revision'],
    'electronics': ['electronic', 'electronics', 'laptop', 'laptops', 'elitebook', 'hp', 'computer', 'pc', 'calculator', 'calculators', 'casio', 'phone', 'charger', 'tech'],
    'hostel': ['hostel', 'furnishing', 'furnishings', 'lamp', 'desk', 'extension', 'socket', 'surge', 'bed', 'room', 'dorm', 'chair'],
    'appliances': ['kitchen', 'appliance', 'appliances', 'kettle', 'toaster', 'sandwich', 'cooker', 'microwave', 'fridge', 'iron'],
    'fashion': ['fashion', 'wearable', 'wearables', 'sneaker', 'sneakers', 'shoe', 'shoes', 'backpack', 'bag', 'hoodie', 'jacket', 'clothes'],
    'other': ['other', 'lab', 'coat', 'flash', 'usb', 'sandisk', 'drive', 'hard', 'storage'],
}

STOP_WORDS = {
    'show', 'me', 'find', 'search', 'looking', 'for', 'want', 'need', 'get', 'list',
    'all', 'available', 'items', 'products', 'product', 'item', 'please', 'can', 'you',
    'buy', 'pay', 'purchase', 'order', 'checkout', 'mpesa', 'm-pesa', 'stk', 'push',
    'add', 'put', 'to', 'my', 'the', 'a', 'an', 'in', 'on', 'of', 'with', 'using',
    'via', 'number', 'phone', 'under', 'below', 'less', 'than', 'max', 'above', 'over',
    'more', 'between', 'and', 'or', 'ksh', 'kes', 'shillings', 'sh', 'cheap', 'cheapest',
    'affordable', 'expensive', 'cart', 'basket', 'do', 'have', 'any', 'what', 'is', 'are',
    'there', 'campus', 'campustrade', 'this', 'that', 'it', 'from', 'cost', 'price', 'how', 'much',
}

PHONE_PATTERN = re.compile(r'(?:\+?254|0)[17]\d(?:[\s-]?\d){7}')


def _parse_amount_token(token):
    cleaned = token.lower().replace(',', '').strip()
    if cleaned.endswith('k'):
        return Decimal(cleaned[:-1]) * Decimal('1000')
    return Decimal(cleaned)


def extract_price_bounds(text):
    lower = text.lower()
    min_price = None
    max_price = None

    between_match = re.search(
        r'between\s+(?:ksh\.?\s*)?(\d[\d,]*(?:\.\d+)?k?)\s+(?:and|to|-)\s+(?:ksh\.?\s*)?(\d[\d,]*(?:\.\d+)?k?)',
        lower,
    )
    if between_match:
        min_price = _parse_amount_token(between_match.group(1))
        max_price = _parse_amount_token(between_match.group(2))
        return min_price, max_price

    max_match = re.search(
        r'(?:under|below|less\s+than|max|up\s+to|budget(?:\s+of)?|<=)\s+(?:ksh\.?\s*)?(\d[\d,]*(?:\.\d+)?k?)',
        lower,
    )
    if max_match:
        max_price = _parse_amount_token(max_match.group(1))

    min_match = re.search(
        r'(?:above|over|more\s+than|at\s+least|min|>=)\s+(?:ksh\.?\s*)?(\d[\d,]*(?:\.\d+)?k?)',
        lower,
    )
    if min_match:
        min_price = _parse_amount_token(min_match.group(1))

    return min_price, max_price


def extract_phone(text):
    match = PHONE_PATTERN.search(text)
    if not match:
        return None
    raw = match.group(0)
    try:
        return format_kenyan_phone(raw)
    except ValueError:
        return None


def serialize_mini_products(products, request):
    serialized = ProductSerializer(products, many=True, context={'request': request}).data
    return [
        {
            'id': item['id'],
            'title': item['title'],
            'price': item['price'],
            'category': item['category'],
            'condition': item['condition'],
            'seller': item['seller'],
            'is_sold': item['is_sold'],
            'image': item['images'][0]['image'] if item.get('images') else None,
        }
        for item in serialized
    ]


def find_matching_products(text, limit=6):
    """
    Queries live unsold PostgreSQL products using price bounds, category synonyms,
    and keyword scoring so queries like 'electronics under 3000' or 'log table' work accurately.
    """
    text_no_phone = PHONE_PATTERN.sub(' ', text)
    min_price, max_price = extract_price_bounds(text_no_phone)
    lower = text_no_phone.lower()

    qs = Product.objects.filter(is_sold=False).prefetch_related('images').select_related('seller')

    if min_price is not None:
        qs = qs.filter(price__gte=min_price)
    if max_price is not None:
        qs = qs.filter(price__lte=max_price)

    tokens = re.findall(r'[a-z0-9]+', lower)
    meaningful = [
        t for t in tokens
        if t not in STOP_WORDS and not t.isdigit() and len(t) >= 2
    ]

    matched_categories = []
    for cat_code, synonyms in CATEGORY_SYNONYMS.items():
        if any(tok in synonyms for tok in meaningful):
            matched_categories.append(cat_code)

    # First try exact keyword matching on title/description
    if meaningful:
        text_q = Q()
        for tok in meaningful:
            text_q |= Q(title__icontains=tok) | Q(description__icontains=tok)
        keyword_qs = qs.filter(text_q)

        if matched_categories:
            combined_qs = qs.filter(text_q | Q(category__in=matched_categories))
        else:
            combined_qs = keyword_qs

        # Prefer items matching the most meaningful keywords in title/description
        candidates = list(combined_qs.distinct())
        if candidates:
            def relevance_score(prod):
                haystack = f"{prod.title} {prod.description} {prod.category}".lower()
                title_lower = prod.title.lower()
                score = sum(3 for tok in meaningful if tok in title_lower)
                score += sum(1 for tok in meaningful if tok in haystack)
                return score

            if any(w in lower for w in ('cheapest', 'lowest', 'affordable', 'cheap')):
                candidates.sort(key=lambda p: (p.price, -relevance_score(p)))
            elif any(w in lower for w in ('expensive', 'highest', 'premium')):
                candidates.sort(key=lambda p: (-p.price, -relevance_score(p)))
            else:
                candidates.sort(key=lambda p: (-relevance_score(p), -p.created_at.timestamp()))
            return candidates[:limit], min_price, max_price

        # If specific keywords matched nothing, return empty rather than random noise
        return [], min_price, max_price

    # No specific keywords: browse / sort / price-only query
    if any(w in lower for w in ('cheapest', 'lowest', 'affordable', 'cheap')):
        qs = qs.order_by('price')
    elif any(w in lower for w in ('expensive', 'highest', 'premium')):
        qs = qs.order_by('-price')
    else:
        qs = qs.order_by('-created_at')

    return list(qs[:limit]), min_price, max_price


def maybe_polish_with_gemini(user_message, fallback_reply, products_summary):
    """
    Optional conversational polish using Google Gemini API when GEMINI_API_KEY is configured.
    All prices, products, cart updates, and M-Pesa calls remain 100% grounded in Django ORM.
    """
    api_key = os.getenv('GEMINI_API_KEY')
    if not api_key:
        return fallback_reply, 'smart-local'

    prompt = (
        "You are CampusBot, the concise friendly AI shopping assistant for CampusTrade (a Kenyan university student marketplace). "
        "Rewrite the factual assistant response below in 1-2 natural, helpful sentences. "
        "NEVER invent products, NEVER change any Ksh prices or counts, and keep it concise.\n\n"
        f"Student message: {user_message}\n"
        f"Grounded items: {products_summary}\n"
        f"Factual base reply: {fallback_reply}"
    )
    try:
        resp = requests.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}",
            json={'contents': [{'parts': [{'text': prompt}]}]},
            timeout=6,
        )
        if resp.ok:
            data = resp.json()
            text = (
                data.get('candidates', [{}])[0]
                .get('content', {})
                .get('parts', [{}])[0]
                .get('text', '')
                .strip()
            )
            if text:
                return text, 'gemini'
    except Exception:
        pass

    return fallback_reply, 'smart-local'


class CampusBotAPIView(APIView):
    """
    POST /api/chat/
    Agentic shopping & M-Pesa checkout assistant wired directly to PostgreSQL, Cart, and Daraja.
    """
    permission_classes = [permissions.AllowAny]

    def _trigger_mpesa_for_products(self, request, products, formatted_phone):
        total_amount = sum((p.price for p in products), Decimal('0.00'))
        label = products[0].title if len(products) == 1 else f"{len(products)} cart items"
        ref = f"CT-{products[0].id}" if len(products) == 1 else f"CT-BOT-{request.user.id}"

        try:
            daraja_res = initiate_stk_push(
                phone=formatted_phone,
                amount=total_amount,
                account_reference=ref,
                transaction_desc='CampusBot Pay',
            )
        except ValueError as err:
            return None, str(err)
        except Exception as err:
            return None, f'Could not reach Safaricom Daraja right now: {err}'

        if daraja_res.get('ResponseCode') != '0':
            return None, daraja_res.get('ResponseDescription', 'Safaricom rejected the STK Push request.')

        primary = products[0]
        txn = MpesaTransaction.objects.create(
            product=primary if len(products) == 1 else None,
            seller=primary.seller,
            buyer=request.user,
            buyer_phone=formatted_phone,
            amount=total_amount,
            channel='CHATBOT',
            merchant_request_id=daraja_res.get('MerchantRequestID', ''),
            checkout_request_id=daraja_res['CheckoutRequestID'],
            status='PENDING',
            result_desc=daraja_res.get('CustomerMessage', ''),
        )
        txn.items.set(products)

        return {
            'transaction_id': txn.id,
            'checkout_request_id': txn.checkout_request_id,
            'amount': f'{total_amount:.2f}',
            'phone': formatted_phone,
            'product_title': label,
            'item_count': len(products),
            'customer_message': daraja_res.get('CustomerMessage', 'Check your phone to enter M-Pesa PIN.'),
        }, None

    def post(self, request):
        message = (request.data.get('message') or '').strip()
        pending_product_id = request.data.get('pending_product_id')

        if not message:
            return Response(
                {'error': 'Message cannot be empty.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        lower = message.lower()
        phone = extract_phone(message)
        is_authenticated = bool(request.user and request.user.is_authenticated)

        # ── 1. M-PESA PAYMENT INTENT (phone provided, or user explicitly asks to pay/buy/checkout) ──
        wants_pay = any(
            kw in lower
            for kw in ('pay', 'buy', 'checkout', 'stk', 'mpesa', 'm-pesa', 'purchase')
        ) or (phone is not None)

        if wants_pay:
            if not is_authenticated:
                return Response({
                    'reply': 'Please log in to your student account first so I can link your M-Pesa payment and receipt safely.',
                    'intent': 'auth_required',
                    'products': [],
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': pending_product_id,
                    'suggestions': ['Show all items', 'Cheapest items'],
                    'engine': 'smart-local',
                })

            target_products = []
            paying_cart = 'cart' in lower or pending_product_id == 'cart'

            if paying_cart:
                CartItem.objects.filter(user=request.user, product__is_sold=True).delete()
                cart_items = list(
                    CartItem.objects.filter(user=request.user, product__is_sold=False)
                    .select_related('product', 'product__seller')
                    .prefetch_related('product__images')
                )
                target_products = [ci.product for ci in cart_items]
                if not target_products:
                    return Response({
                        'reply': 'Your Campus Cart is currently empty! Ask me to search for an item or add one to your cart first.',
                        'intent': 'view_cart',
                        'products': [],
                        'cart_updated': False,
                        'payment': None,
                        'pending_product_id': None,
                        'suggestions': ['Show all items', 'Items under Ksh 2000'],
                        'engine': 'smart-local',
                    })
            else:
                # Try explicit pending_product_id first if message is just a phone number or short confirmation
                matched_from_text, _, _ = find_matching_products(message, limit=3)
                if pending_product_id and str(pending_product_id).isdigit():
                    pending_prod = Product.objects.filter(id=int(pending_product_id), is_sold=False).first()
                    if pending_prod and (phone is not None or not matched_from_text):
                        target_products = [pending_prod]

                if not target_products and matched_from_text:
                    target_products = [matched_from_text[0]]

                # If user only typed a phone number (or "pay now") with no named product, fall back to their Cart
                if not target_products:
                    CartItem.objects.filter(user=request.user, product__is_sold=True).delete()
                    cart_items = list(
                        CartItem.objects.filter(user=request.user, product__is_sold=False)
                        .select_related('product', 'product__seller')
                    )
                    if cart_items:
                        target_products = [ci.product for ci in cart_items]
                        paying_cart = True

            if not target_products:
                top_items, _, _ = find_matching_products('cheapest', limit=4)
                return Response({
                    'reply': 'Which item would you like to pay for via M-Pesa? Tap "Pay M-Pesa" on any item below, or tell me the item name and your phone number (e.g. "Pay for Log Table Book 0712345678").',
                    'intent': 'mpesa_select_item',
                    'products': serialize_mini_products(top_items, request),
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': None,
                    'suggestions': ['Show my cart', 'Cheapest items'],
                    'engine': 'smart-local',
                })

            # We have target product(s) — check if phone number was supplied
            if not phone:
                total = sum((p.price for p in target_products), Decimal('0.00'))
                label = target_products[0].title if len(target_products) == 1 else f'{len(target_products)} items in your cart'
                next_pending = 'cart' if paying_cart else target_products[0].id
                return Response({
                    'reply': f'Ready to send an M-Pesa STK Push of **Ksh {total:.2f}** for **{label}**! Just reply with your Safaricom phone number (e.g. `0712345678`).',
                    'intent': 'mpesa_need_phone',
                    'products': serialize_mini_products(target_products, request),
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': next_pending,
                    'suggestions': ['Show my cart', 'Show all items'],
                    'engine': 'smart-local',
                })

            # Execute REAL Safaricom Daraja STK Push!
            payment_payload, err = self._trigger_mpesa_for_products(request, target_products, phone)
            if err:
                return Response({
                    'reply': f'I could not send the M-Pesa prompt: {err}',
                    'intent': 'mpesa_error',
                    'products': serialize_mini_products(target_products, request),
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': 'cart' if paying_cart else target_products[0].id,
                    'suggestions': ['Retry payment', 'Show my cart'],
                    'engine': 'smart-local',
                })

            return Response({
                'reply': (
                    f"M-Pesa STK Push sent to **{phone}** for **Ksh {payment_payload['amount']}** "
                    f"({payment_payload['product_title']}). Check your phone and enter your M-Pesa PIN — I'll confirm your receipt right here automatically!"
                ),
                'intent': 'mpesa_payment',
                'products': [],
                'cart_updated': False,
                'payment': payment_payload,
                'pending_product_id': None,
                'suggestions': ['Show all items', 'Show my cart'],
                'engine': 'smart-local',
            })

        # ── 2. ADD TO CART INTENT ──
        if ('add' in lower or 'put' in lower) and 'cart' in lower:
            if not is_authenticated:
                return Response({
                    'reply': 'Log in first so I can save items to your Campus Cart!',
                    'intent': 'auth_required',
                    'products': [],
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': None,
                    'suggestions': ['Show all items'],
                    'engine': 'smart-local',
                })

            matched, _, _ = find_matching_products(message, limit=1)
            if not matched:
                return Response({
                    'reply': 'I could not match that item in the active listings. Tell me the product name (e.g. "Add Casio calculator to my cart") or click "+ Cart" on any item card.',
                    'intent': 'add_to_cart',
                    'products': [],
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': None,
                    'suggestions': ['Show all items', 'Show my cart'],
                    'engine': 'smart-local',
                })

            product = matched[0]
            CartItem.objects.get_or_create(user=request.user, product=product)
            cart_items = list(CartItem.objects.filter(user=request.user, product__is_sold=False).select_related('product'))
            total = sum((ci.product.price for ci in cart_items), Decimal('0.00'))
            return Response({
                'reply': f'Added **{product.title}** (Ksh {product.price}) to your Campus Cart! You now have {len(cart_items)} item(s) totaling **Ksh {total:.2f}**. Want to pay for your cart with M-Pesa?',
                'intent': 'add_to_cart',
                'products': serialize_mini_products([product], request),
                'cart_updated': True,
                'payment': None,
                'pending_product_id': 'cart',
                'suggestions': ['Pay for my cart with M-Pesa', 'Show my cart', 'Show more items'],
                'engine': 'smart-local',
            })

        # ── 3. VIEW CART INTENT ──
        if 'cart' in lower or 'basket' in lower:
            if not is_authenticated:
                return Response({
                    'reply': 'Please log in to view your Campus Cart and check out via M-Pesa.',
                    'intent': 'auth_required',
                    'products': [],
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': None,
                    'suggestions': ['Show all items'],
                    'engine': 'smart-local',
                })

            CartItem.objects.filter(user=request.user, product__is_sold=True).delete()
            cart_items = list(
                CartItem.objects.filter(user=request.user, product__is_sold=False)
                .select_related('product', 'product__seller')
                .prefetch_related('product__images')
            )
            if not cart_items:
                return Response({
                    'reply': 'Your Campus Cart is empty right now. Ask me for textbooks, electronics, or items under a budget and I will find great deals!',
                    'intent': 'view_cart',
                    'products': [],
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': None,
                    'suggestions': ['Show all items', 'Items under Ksh 2000', 'Cheapest items'],
                    'engine': 'smart-local',
                })

            prods = [ci.product for ci in cart_items]
            total = sum((p.price for p in prods), Decimal('0.00'))
            return Response({
                'reply': f'You have **{len(prods)} item(s)** in your Campus Cart totaling **Ksh {total:.2f}**. Reply with your M-Pesa number (e.g. `0712345678`) whenever you are ready to pay!',
                'intent': 'view_cart',
                'products': serialize_mini_products(prods, request),
                'cart_updated': False,
                'payment': None,
                'pending_product_id': 'cart',
                'suggestions': ['Pay for my cart with M-Pesa', 'Show all items'],
                'engine': 'smart-local',
            })

        # ── 4. GREETING / HELP INTENT ──
        if re.fullmatch(r'(hi|hello|hey|sasa|niaje|mambo|help|start|what can you do\??)', lower):
            active_count = Product.objects.filter(is_sold=False).count()
            return Response({
                'reply': (
                    f"Hey! I'm **CampusBot**, your CampusTrade shopping & M-Pesa assistant. "
                    f"There are **{active_count} active student listings** right now. "
                    "Ask me to search products by budget or category, add items to your cart, or type an item + your M-Pesa phone number to pay right inside this chat!"
                ),
                'intent': 'greeting',
                'products': [],
                'cart_updated': False,
                'payment': None,
                'pending_product_id': None,
                'suggestions': ['Show all items', 'Items under Ksh 2000', 'Cheapest items', 'Show my cart'],
                'engine': 'smart-local',
            })

        # ── 5. LIVE DATABASE PRODUCT SEARCH INTENT ──
        matched_products, min_price, max_price = find_matching_products(message, limit=6)
        if not matched_products:
            fallback_prods = list(
                Product.objects.filter(is_sold=False)
                .prefetch_related('images')
                .select_related('seller')
                .order_by('price')[:3]
            )
            return Response({
                'reply': f'I did not find an exact match for "{message}" in our active listings. Here are a few affordable campus deals currently available:',
                'intent': 'search_empty',
                'products': serialize_mini_products(fallback_prods, request),
                'cart_updated': False,
                'payment': None,
                'pending_product_id': None,
                'suggestions': ['Show all items', 'Textbooks', 'Electronics', 'Hostel gear'],
                'engine': 'smart-local',
            })

        budget_note = ''
        if min_price is not None and max_price is not None:
            budget_note = f' between Ksh {min_price:.0f} and Ksh {max_price:.0f}'
        elif max_price is not None:
            budget_note = f' under Ksh {max_price:.0f}'
        elif min_price is not None:
            budget_note = f' above Ksh {min_price:.0f}'

        base_reply = (
            f"I found **{len(matched_products)} active listing(s)**{budget_note} matching your search. "
            "Tap **+ Cart** or **Pay M-Pesa** on any item below!"
        )
        summary_str = ', '.join(f"{p.title} (Ksh {p.price})" for p in matched_products)
        final_reply, engine = maybe_polish_with_gemini(message, base_reply, summary_str)

        return Response({
            'reply': final_reply,
            'intent': 'search_products',
            'products': serialize_mini_products(matched_products, request),
            'cart_updated': False,
            'payment': None,
            'pending_product_id': matched_products[0].id if len(matched_products) == 1 else None,
            'suggestions': ['Cheapest items', 'Show my cart', 'Items under Ksh 2000'],
            'engine': engine,
        })
