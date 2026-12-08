import base64
from datetime import datetime
from decimal import Decimal
from zoneinfo import ZoneInfo
import requests
from requests.auth import HTTPBasicAuth
from django.conf import settings


def get_base_url():
    if settings.MPESA_ENVIRONMENT == 'production':
        return 'https://api.safaricom.co.ke'
    return 'https://sandbox.safaricom.co.ke'


def format_kenyan_phone(phone):
    """
    Converts 0712345678, 0112345678, +254712345678, or 712345678
    into Safaricom's required 254XXXXXXXXX format.
    """
    cleaned = str(phone).strip().replace(' ', '').replace('-', '').replace('+', '')

    if cleaned.startswith('0') and len(cleaned) == 10:
        cleaned = '254' + cleaned[1:]
    elif len(cleaned) == 9 and cleaned[0] in ('7', '1'):
        cleaned = '254' + cleaned

    if not (cleaned.isdigit() and len(cleaned) == 12 and cleaned[:4] in (
        '2547', '2541'
    )):
        raise ValueError('Enter a valid Safaricom/Kenyan number (e.g. 0712345678).')

    return cleaned


def get_access_token():
    """
    Step 1 of Daraja: Exchange Consumer Key & Secret for a temporary Bearer token.
    """
    url = f"{get_base_url()}/oauth/v1/generate?grant_type=client_credentials"
    response = requests.get(
        url,
        auth=HTTPBasicAuth(settings.MPESA_CONSUMER_KEY, settings.MPESA_CONSUMER_SECRET),
        timeout=15,
    )
    response.raise_for_status()
    return response.json()['access_token']


def generate_password():
    """
    Step 2 of Daraja: Base64-encode Shortcode + Passkey + Timestamp (YYYYMMDDHHMMSS).
    """
    timestamp = datetime.now(ZoneInfo('Africa/Nairobi')).strftime('%Y%m%d%H%M%S')
    raw_string = f"{settings.MPESA_SHORTCODE}{settings.MPESA_PASSKEY}{timestamp}"
    password = base64.b64encode(raw_string.encode('utf-8')).decode('utf-8')
    return password, timestamp


def initiate_stk_push(phone, amount, account_reference='CampusTrade', transaction_desc='Item Payment'):
    """
    Step 3 of Daraja: Send the Lipa na M-Pesa Express (STK Push) request to Safaricom.
    """
    formatted_phone = format_kenyan_phone(phone)
    access_token = get_access_token()
    password, timestamp = generate_password()
    whole_amount = max(1, int(Decimal(str(amount))))

    url = f"{get_base_url()}/mpesa/stkpush/v1/processrequest"
    headers = {
        'Authorization': f'Bearer {access_token}',
        'Content-Type': 'application/json',
    }
    payload = {
        'BusinessShortCode': settings.MPESA_SHORTCODE,
        'Password': password,
        'Timestamp': timestamp,
        'TransactionType': 'CustomerPayBillOnline',
        'Amount': whole_amount,
        'PartyA': formatted_phone,
        'PartyB': settings.MPESA_SHORTCODE,
        'PhoneNumber': formatted_phone,
        'CallBackURL': settings.MPESA_CALLBACK_URL,
        'AccountReference': str(account_reference)[:12],
        'TransactionDesc': str(transaction_desc)[:13],
    }

    response = requests.post(url, json=payload, headers=headers, timeout=20)
    data = response.json()
    if not response.ok:
        error_msg = data.get('errorMessage') or data.get('ResponseDescription') or 'Safaricom request failed.'
        raise ValueError(error_msg)
    return data