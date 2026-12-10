import os
import re
from decimal import Decimal
import requests
from django.db.models import Q
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts_app.models import SEMESTER_PASS_PRICE, SellerProfile, get_seller_quota_status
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
            'seller_email': item.get('seller_email', ''),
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

    if meaningful:
        text_q = Q()
        for tok in meaningful:
            text_q |= Q(title__icontains=tok) | Q(description__icontains=tok)
        keyword_qs = qs.filter(text_q)

        if matched_categories:
            combined_qs = qs.filter(text_q | Q(category__in=matched_categories))
        else:
            combined_qs = keyword_qs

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

        return [], min_price, max_price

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
    All prices, products, cart updates, and M-Pesa Pass calls remain 100% grounded in Django ORM.
    """
    api_key = os.getenv('GEMINI_API_KEY')
    if not api_key:
        return fallback_reply, 'smart-local'

    prompt = (
        "You are CampusBot, the concise friendly shopping assistant for CampusTrade (a Kenyan university student marketplace). "
        "Note: CampusTrade's only platform payment is the Ksh 150 Semester Pass (for students posting 3+ items over 4 months); "
        "buyers pay sellers directly face-to-face on campus. "
        "Rewrite the factual response below in 1-2 natural, helpful sentences. "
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
    Shopping & Semester Pass assistant wired directly to PostgreSQL, Cart, and Daraja STK Push.
    M-Pesa inside CampusBot unlocks the Ksh 150 Semester Pass (4 months) for posting 3+ items,
    while buyers pay item sellers directly when meeting on campus.
    """
    permission_classes = [permissions.AllowAny]

    def _trigger_semester_pass_stk(self, request, formatted_phone):
        profile, _ = SellerProfile.objects.get_or_create(user=request.user)
        if profile.has_active_pass:
            expiry = profile.pass_expires_at.strftime('%b %d, %Y')
            return None, f'Your Semester Pass is already active until {expiry} — you already have unlimited listings!'

        try:
            daraja_res = initiate_stk_push(
                phone=formatted_phone,
                amount=SEMESTER_PASS_PRICE,
                account_reference=f'CT-PASS-{request.user.id}',
                transaction_desc='Semester Pass',
            )
        except ValueError as err:
            return None, str(err)
        except Exception as err:
            return None, f'Could not reach Safaricom Daraja right now: {err}'

        if daraja_res.get('ResponseCode') != '0':
            return None, daraja_res.get('ResponseDescription', 'Safaricom rejected the STK Push request.')

        txn = MpesaTransaction.objects.create(
            product=None,
            seller=request.user,
            buyer=request.user,
            buyer_phone=formatted_phone,
            amount=SEMESTER_PASS_PRICE,
            channel='PASS',
            payout_status='NOT_REQUIRED',
            merchant_request_id=daraja_res.get('MerchantRequestID', ''),
            checkout_request_id=daraja_res['CheckoutRequestID'],
            status='PENDING',
            result_desc=daraja_res.get('CustomerMessage', ''),
        )

        return {
            'transaction_id': txn.id,
            'checkout_request_id': txn.checkout_request_id,
            'amount': f'{SEMESTER_PASS_PRICE:.2f}',
            'phone': formatted_phone,
            'product_title': 'Semester Pass (4 Months)',
            'customer_message': daraja_res.get(
                'CustomerMessage', 'Check your phone to pay Ksh 150 and unlock unlimited listings.'
            ),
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

        pass_word_pattern = re.compile(
            r'\b(?:semester\s+pass|pass|upgrade|limit|quota|unlimited|plan|subscription|unlock)\b',
            re.IGNORECASE,
        )
        platform_fee_pattern = re.compile(
            r'(?:\b(?:platform\s+fee|3rd\s+item|third\s+item|pay\s+(?:ksh\s*)?150)\b)',
            re.IGNORECASE,
        )
        asks_about_pass = bool(
            pass_word_pattern.search(lower)
            or platform_fee_pattern.search(lower)
            or (phone is not None and pending_product_id == 'semester_pass')
            or (phone is not None and 'semester' in lower)
        )
        asks_to_pay_item = bool(
            re.search(r'\b(?:pay|buy|checkout|mpesa|m-pesa|stk|purchase)\b', lower)
        )

        # ── 1. SEMESTER PASS UPGRADE / IN-CHAT M-PESA STK PUSH (KSH 150) ──

        if asks_about_pass or (phone is not None and pending_product_id == 'semester_pass') or (asks_to_pay_item and pending_product_id == 'semester_pass'):
            if not is_authenticated:
                return Response({
                    'reply': 'Log in to your student account first so I can check your listing quota and activate your **Ksh 150 Semester Pass** via M-Pesa.',
                    'intent': 'auth_required',
                    'products': [],
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': 'semester_pass',
                    'suggestions': ['Show all items', 'Cheapest items'],
                    'engine': 'smart-local',
                })

            quota = get_seller_quota_status(request.user)
            if quota['is_exempt']:
                return Response({
                    'reply': 'You are logged in with a **Staff Admin** account — unlimited marketplace listings are already enabled!',
                    'intent': 'semester_pass_status',
                    'products': [],
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': None,
                    'suggestions': ['Show all items', 'Show my cart'],
                    'engine': 'smart-local',
                })

            if quota['has_semester_pass']:
                expiry = quota['pass_expires_at'].strftime('%b %d, %Y')
                return Response({
                    'reply': f'Your **Semester Pass** is already active until **{expiry}**! You can post unlimited listings.',
                    'intent': 'semester_pass_status',
                    'products': [],
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': None,
                    'suggestions': ['Show all items', 'Show my cart'],
                    'engine': 'smart-local',
                })

            if not phone:
                return Response({
                    'reply': (
                        f"You are currently on the **Free Plan** ({quota['listings_used']} of {quota['free_limit']} free listings used). "
                        f"Your **Semester Pass (Ksh {quota['pass_price']} for 4 months)** unlocks unlimited listings!\n\n"
                        "Reply with your Safaricom M-Pesa number (e.g. `0712345678`) and I'll send the **Ksh 150 STK Push** straight to your phone."
                    ),
                    'intent': 'semester_pass_need_phone',
                    'products': [],
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': 'semester_pass',
                    'suggestions': ['Show all items', 'Show my cart'],
                    'engine': 'smart-local',
                })

            payment_payload, err = self._trigger_semester_pass_stk(request, phone)
            if err:
                return Response({
                    'reply': f'I could not send the Ksh 150 Semester Pass prompt: {err}',
                    'intent': 'mpesa_error',
                    'products': [],
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': 'semester_pass',
                    'suggestions': ['Show my plan', 'Show all items'],
                    'engine': 'smart-local',
                })

            return Response({
                'reply': (
                    f"M-Pesa STK Push sent to **{phone}** for **Ksh 150.00** (CampusTrade 4-Month Semester Pass). "
                    "Enter your M-Pesa PIN on your phone — I'll unlock your unlimited listings right here automatically!"
                ),
                'intent': 'mpesa_payment',
                'products': [],
                'cart_updated': False,
                'payment': payment_payload,
                'pending_product_id': None,
                'suggestions': ['Show all items', 'Show my cart'],
                'engine': 'smart-local',
            })

        # ── 2. ITEM PAYMENT EXPLANATION (NO PLATFORM ESCROW — DIRECT CAMPUS DEAL) ──
        if asks_to_pay_item:
            matched, _, _ = find_matching_products(message, limit=3)
            if matched:
                top = matched[0]
                return Response({
                    'reply': (
                        f"CampusTrade lets you trade directly with fellow students with **0% buyer fees** — you meet **@{top.seller}** "
                        f"on campus, inspect **{top.title}** (Ksh {top.price}), and pay them directly in person!\n\n"
                        "Want to sell 3+ items yourself? Ask me to **Unlock Semester Pass (Ksh 150)** via M-Pesa."
                    ),
                    'intent': 'direct_meetup_info',
                    'products': serialize_mini_products(matched, request),
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': None,
                    'suggestions': ['Unlock Semester Pass (Ksh 150)', 'Show my cart', 'Show all items'],
                    'engine': 'smart-local',
                })

            return Response({
                'reply': (
                    "CampusTrade doesn't hold item money — buyers meet sellers on campus and pay them directly after inspecting the item. "
                    "The only M-Pesa fee on CampusTrade is our **Ksh 150 Semester Pass** if you want to post 3 or more active listings (for 4 months)!"
                ),
                'intent': 'direct_meetup_info',
                'products': [],
                'cart_updated': False,
                'payment': None,
                'pending_product_id': None,
                'suggestions': ['Unlock Semester Pass (Ksh 150)', 'Show all items', 'Show my cart'],
                'engine': 'smart-local',
            })

        # ── 3. ADD TO CART / SAVED LIST INTENT ──
        if ('add' in lower or 'put' in lower or 'save' in lower) and ('cart' in lower or 'bag' in lower or 'list' in lower):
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
                    'reply': 'Tell me the exact product name you want to save (e.g. "Add Casio calculator to my cart") or click the bag icon on any listing card.',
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
                'reply': f'Saved **{product.title}** (Ksh {product.price}) to your Campus Cart! You have {len(cart_items)} saved item(s) totaling **Ksh {total:.2f}**.',
                'intent': 'add_to_cart',
                'products': serialize_mini_products([product], request),
                'cart_updated': True,
                'payment': None,
                'pending_product_id': None,
                'suggestions': ['Show my cart', 'Unlock Semester Pass (Ksh 150)', 'Show more items'],
                'engine': 'smart-local',
            })

        # ── 4. VIEW CART INTENT ──
        if 'cart' in lower or 'basket' in lower:
            if not is_authenticated:
                return Response({
                    'reply': 'Please log in to view your saved Campus Cart items.',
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
                    'reply': 'Your Campus Cart is empty right now. Ask me for textbooks, electronics, or items under a budget and I will find great campus deals!',
                    'intent': 'view_cart',
                    'products': [],
                    'cart_updated': False,
                    'payment': None,
                    'pending_product_id': None,
                    'suggestions': ['Show all items', 'Items under Ksh 2000', 'Unlock Semester Pass (Ksh 150)'],
                    'engine': 'smart-local',
                })

            prods = [ci.product for ci in cart_items]
            total = sum((p.price for p in prods), Decimal('0.00'))
            return Response({
                'reply': f'You have **{len(prods)} saved item(s)** in your Campus Cart (estimated total **Ksh {total:.2f}**). Open any item or tap Contact Seller to meet on campus!',
                'intent': 'view_cart',
                'products': serialize_mini_products(prods, request),
                'cart_updated': False,
                'payment': None,
                'pending_product_id': None,
                'suggestions': ['Unlock Semester Pass (Ksh 150)', 'Show all items'],
                'engine': 'smart-local',
            })

        # ── 5. GREETING / HELP INTENT ──
        if re.fullmatch(r'(hi|hello|hey|sasa|niaje|mambo|help|start|what can you do\??)', lower):
            active_count = Product.objects.filter(is_sold=False).count()
            return Response({
                'reply': (
                    f"Hey! I'm **CampusBot**. There are **{active_count} active student listings** on CampusTrade right now.\n\n"
                    "I can help you search items by category or budget, save them to your Cart, or pay for your **Ksh 150 Semester Pass** via M-Pesa (to unlock 3+ listings for 4 months)!"
                ),
                'intent': 'greeting',
                'products': [],
                'cart_updated': False,
                'payment': None,
                'pending_product_id': None,
                'suggestions': ['Show all items', 'Items under Ksh 2000', 'Unlock Semester Pass (Ksh 150)', 'Show my cart'],
                'engine': 'smart-local',
            })

        # ── 6. LIVE DATABASE PRODUCT SEARCH INTENT ──
        matched_products, min_price, max_price = find_matching_products(message, limit=6)
        if not matched_products:
            fallback_prods = list(
                Product.objects.filter(is_sold=False)
                .prefetch_related('images')
                .select_related('seller')
                .order_by('price')[:3]
            )
            return Response({
                'reply': f'I did not find an exact match for "{message}" in active listings. Here are a few affordable campus items available right now:',
                'intent': 'search_empty',
                'products': serialize_mini_products(fallback_prods, request),
                'cart_updated': False,
                'payment': None,
                'pending_product_id': None,
                'suggestions': ['Show all items', 'Textbooks', 'Electronics', 'Unlock Semester Pass (Ksh 150)'],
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
            f"I found **{len(matched_products)} active listing(s)**{budget_note}. "
            "Tap **+ Cart** to save an item or **Contact Seller** to arrange an on-campus meetup!"
        )
        summary_str = ', '.join(f"{p.title} (Ksh {p.price})" for p in matched_products)
        final_reply, engine = maybe_polish_with_gemini(message, base_reply, summary_str)

        return Response({
            'reply': final_reply,
            'intent': 'search_products',
            'products': serialize_mini_products(matched_products, request),
            'cart_updated': False,
            'payment': None,
            'pending_product_id': None,
            'suggestions': ['Cheapest items', 'Show my cart', 'Unlock Semester Pass (Ksh 150)'],
            'engine': engine,
        })
