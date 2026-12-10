import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authService, chatService, mpesaService } from '../services/api';
import { useCart } from '../context/useCart';

function renderFormattedText(text) {
  if (!text) return null;
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={idx} className="ct-bot-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function ChatPaymentTracker({ payment, onPaid }) {
  const [phase, setPhase] = useState('waiting'); // waiting | paid | failed
  const [receipt, setReceipt] = useState('');
  const [detail, setDetail] = useState(
    payment.customer_message || 'Enter your M-Pesa PIN on your phone...'
  );
  const onPaidRef = useRef(onPaid);

  useEffect(() => {
    onPaidRef.current = onPaid;
  }, [onPaid]);

  useEffect(() => {
    if (phase !== 'waiting' || !payment?.checkout_request_id) return;

    let attempts = 0;
    const interval = setInterval(async () => {
      attempts += 1;
      try {
        const res = await mpesaService.checkStatus(payment.checkout_request_id);
        if (res.status === 'PAID') {
          setPhase('paid');
          setReceipt(res.mpesa_receipt_number || 'CONFIRMED');
          setDetail('Semester Pass activated for 4 months! You can now post unlimited listings.');
          clearInterval(interval);
          if (onPaidRef.current) onPaidRef.current();
        } else if (res.status === 'FAILED') {
          setPhase('failed');
          setDetail(res.result_desc || 'Payment cancelled or did not complete.');
          clearInterval(interval);
        } else if (attempts >= 25) {
          setPhase('failed');
          setDetail('Timed out waiting for M-Pesa confirmation.');
          clearInterval(interval);
        }
      } catch {
        // Keep polling through temporary network hiccups
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [phase, payment?.checkout_request_id]);

  return (
    <div className={`ct-bot-payment-card phase-${phase}`}>
      <div className="d-flex align-items-center justify-content-between mb-1">
        <span className="fw-bold small d-flex align-items-center gap-1">
          {phase === 'waiting' && (
            <>
              <span className="spinner-border spinner-border-sm" role="status"></span>
              M-Pesa STK Push Active
            </>
          )}
          {phase === 'paid' && (
            <>
              <i className="bi bi-check-circle-fill"></i>
              Semester Pass Unlocked!
            </>
          )}
          {phase === 'failed' && (
            <>
              <i className="bi bi-x-circle-fill"></i>
              Payment Not Completed
            </>
          )}
        </span>
        <span className="fw-bolder small">Ksh {payment.amount}</span>
      </div>

      <div className="small opacity-75 mb-1">
        {payment.product_title} &bull; {payment.phone}
      </div>
      <div className="small">{detail}</div>

      {phase === 'paid' && receipt && (
        <div className="ct-bot-receipt mt-2">
          <i className="bi bi-receipt me-1"></i>
          Receipt: <strong>{receipt}</strong>
        </div>
      )}
    </div>
  );
}

const INITIAL_MESSAGES = [
  {
    id: 'welcome',
    role: 'bot',
    text: "Hi! I'm **CampusBot**. Ask me to search listings by budget or category, save items to your Cart, or unlock your **Ksh 150 Semester Pass (4 months)** via M-Pesa so you can post 3+ items!",
    products: [],
    suggestions: ['Show all items', 'Items under Ksh 2000', 'Unlock Semester Pass (Ksh 150)', 'Show my cart'],
  },
];

export default function CampusBot({ user }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { addToCart, isInCart, refreshCart, openDrawer } = useCart();

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);

  const endRef = useRef(null);
  const inputRef = useRef(null);
  const msgCounterRef = useRef(1);
  const nextId = (prefix) => {
    msgCounterRef.current += 1;
    return `${prefix}-${msgCounterRef.current}`;
  };

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  if (location.pathname.startsWith('/admin')) {
    return null;
  }

  const sendUserMessage = async (rawText, overridePending = undefined) => {
    const text = rawText.trim();
    if (!text || sending) return;

    const effectivePending =
      overridePending !== undefined ? overridePending : pendingAction;

    const userMsg = {
      id: nextId('user'),
      role: 'user',
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await chatService.sendMessage(text, effectivePending);
      if (res.cart_updated) {
        refreshCart();
      }
      setPendingAction(res.pending_product_id ?? null);

      const botMsg = {
        id: nextId('bot'),
        role: 'bot',
        text: res.reply,
        intent: res.intent,
        products: res.products || [],
        payment: res.payment || null,
        suggestions: res.suggestions || [],
        engine: res.engine,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId('err'),
          role: 'bot',
          text: 'Sorry, I could not reach the CampusTrade server right now. Please try again in a moment.',
          suggestions: ['Show all items'],
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendUserMessage(input);
  };

  const handleCardAddToCart = async (product) => {
    if (!user) {
      setOpen(false);
      navigate('/login');
      return;
    }
    const res = await addToCart(product.id);
    if (res.ok) {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId('bot-cart'),
          role: 'bot',
          text: `Saved **${product.title}** (Ksh ${product.price}) to your Campus Cart! Open your Cart anytime to review items and email sellers directly.`,
          suggestions: ['Show my cart', 'Show all items'],
        },
      ]);
    }
  };

  const lastBotMsg = [...messages].reverse().find((m) => m.role === 'bot');

  return (
    <div className="ct-bot-wrapper">
      {open && (
        <section
          className="ct-bot-panel"
          aria-labelledby="campusbot-heading"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
        >
          {/* Header */}
          <header className="ct-bot-header">
            <div className="d-flex align-items-center gap-2">
              <span className="ct-bot-avatar">
                <i className="bi bi-chat-dots-fill"></i>
              </span>
              <div>
                <h2 id="campusbot-heading" className="h6 fw-bold mb-0 text-white">
                  CampusBot
                </h2>
                <div className="ct-bot-status">
                  Search items &amp; unlock Semester Pass
                </div>
              </div>
            </div>

            <div className="d-flex align-items-center gap-1">
              {user && (
                <button
                  type="button"
                  className="btn btn-sm text-white-50 p-1"
                  title="Open Cart Drawer"
                  aria-label="Open Cart Drawer"
                  onClick={openDrawer}
                >
                  <i className="bi bi-bag"></i>
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm text-white p-1"
                aria-label="Close CampusBot"
                onClick={() => setOpen(false)}
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>
          </header>

          {/* Messages Stream */}
          <div className="ct-bot-messages" aria-live="polite">
            {messages.map((msg) => (
              <div key={msg.id} className={`ct-bot-row ${msg.role}`}>
                <div className={`ct-bot-bubble ${msg.role}`}>
                  <div className="ct-bot-text">{renderFormattedText(msg.text)}</div>

                  {msg.intent === 'auth_required' && (
                    <div className="mt-2">
                      <Link
                        to="/login"
                        onClick={() => setOpen(false)}
                        className="btn btn-sm btn-success fw-semibold"
                      >
                        <i className="bi bi-box-arrow-in-right me-1"></i>
                        Log In to Continue
                      </Link>
                    </div>
                  )}

                  {/* Embedded Interactive Product Cards */}
                  {msg.products && msg.products.length > 0 && (
                    <div className="ct-bot-products mt-2">
                      {msg.products.map((prod) => {
                        const alreadyInCart = isInCart(prod.id);
                        return (
                          <div key={prod.id} className="ct-bot-prod-card">
                            <div className="d-flex gap-2 align-items-center">
                              {prod.image ? (
                                <img
                                  src={prod.image}
                                  alt={prod.title}
                                  className="ct-bot-prod-thumb"
                                />
                              ) : (
                                <div className="ct-bot-prod-thumb d-flex align-items-center justify-content-center text-secondary">
                                  <i className="bi bi-image"></i>
                                </div>
                              )}
                              <div className="min-w-0 flex-grow-1">
                                <Link
                                  to={`/products/${prod.id}`}
                                  onClick={() => setOpen(false)}
                                  className="fw-semibold d-block text-truncate"
                                  style={{ color: 'var(--text-primary)', fontSize: '0.82rem' }}
                                >
                                  {prod.title}
                                </Link>
                                <div className="fw-bold" style={{ color: '#16a34a', fontSize: '0.82rem' }}>
                                  Ksh {prod.price}
                                </div>
                              </div>
                            </div>

                            <div className="d-flex gap-1 mt-2">
                              <button
                                type="button"
                                className="ct-bot-mini-btn outline flex-grow-1"
                                onClick={() => handleCardAddToCart(prod)}
                              >
                                <i className={`bi ${alreadyInCart ? 'bi-bag-check-fill' : 'bi-bag-plus'} me-1`}></i>
                                {alreadyInCart ? 'In Cart' : '+ Cart'}
                              </button>
                              <Link
                                to={`/products/${prod.id}`}
                                onClick={() => setOpen(false)}
                                className="ct-bot-mini-btn solid flex-grow-1 text-center text-decoration-none"
                              >
                                <i className="bi bi-eye me-1"></i>
                                View Item
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Live M-Pesa Semester Pass Status Card */}
                  {msg.payment && (
                    <ChatPaymentTracker
                      payment={msg.payment}
                      onPaid={() => {
                        authService.refreshUser().catch(() => {});
                        refreshCart();
                      }}
                    />
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="ct-bot-row bot">
                <div className="ct-bot-bubble bot d-flex align-items-center gap-2">
                  <span className="spinner-border spinner-border-sm text-success" role="status"></span>
                  <span className="small text-secondary">CampusBot is checking live listings...</span>
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Contextual Suggestions */}
          {lastBotMsg?.suggestions?.length > 0 && !sending && (
            <div className="ct-bot-chips">
              {lastBotMsg.suggestions.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="ct-bot-chip"
                  onClick={() => sendUserMessage(chip)}
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <form onSubmit={handleSubmit} className="ct-bot-input-bar">
            <input
              ref={inputRef}
              type="text"
              className="ct-bot-input"
              placeholder={
                pendingAction === 'semester_pass'
                  ? 'Enter Safaricom phone for Ksh 150 Pass (07...)...'
                  : 'Search items, budget, or unlock Semester Pass...'
              }
              aria-label="Message CampusBot"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
            />
            <button
              type="submit"
              className="ct-bot-send"
              disabled={sending || !input.trim()}
              aria-label="Send message"
            >
              <i className="bi bi-send-fill"></i>
            </button>
          </form>
        </section>
      )}

      {/* Floating Launcher Pill */}
      <button
        type="button"
        className={`ct-bot-fab ${open ? 'is-open' : ''}`}
        aria-expanded={open}
        aria-label={open ? 'Close CampusBot' : 'Open CampusBot'}
        onClick={() => setOpen((prev) => !prev)}
      >
        <i className={`bi ${open ? 'bi-x-lg' : 'bi-chat-dots-fill'}`}></i>
        {!open && <span className="ct-bot-fab-label">CampusBot</span>}
      </button>
    </div>
  );
}
