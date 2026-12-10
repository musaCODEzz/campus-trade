import { useState } from 'react';
import { contactService } from '../services/api';

export default function Contact() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setLoading(true);

    try {
      await contactService.sendMessage({ name, email, message });
      setSuccess(true);
      setName('');
      setEmail('');
      setMessage('');
    } catch {
      setError('Unable to send message right now. Please try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container py-5 my-md-4">
      <div
        className="mx-auto"
        style={{
          maxWidth: '560px',
          background: 'var(--card-bg)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          padding: '40px 36px',
        }}
      >
        <h1
          style={{
            fontSize: '2.4rem',
            fontWeight: '800',
            color: 'var(--text-primary)',
            letterSpacing: '-0.5px',
            marginBottom: '6px',
          }}
        >
          Get In Touch<span style={{ color: 'var(--accent-lime)' }}>.</span>
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginBottom: '32px' }}>
          Have an inquiry or need assistance with your campus listing? Reach out directly.
        </p>

        {success && (
          <div
            className="alert alert-success py-3 px-3 mb-4"
            style={{ fontSize: '0.92rem', borderRadius: '8px' }}
          >
            <i className="bi bi-check-circle-fill me-2"></i>
            Thank you! Your message has been sent to our campus team.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="alert alert-danger py-2 px-3 mb-4"
            style={{ fontSize: '0.88rem', borderRadius: '6px' }}
          >
            <i className="bi bi-exclamation-triangle-fill me-2"></i>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="mb-3">
            <label htmlFor="contact-name" className="form-label-dark">Your Full Name</label>
            <input
              id="contact-name"
              name="name"
              type="text"
              required
              className="form-control-dark"
              placeholder="Musa Maxwell"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />
          </div>

          <div className="mb-3">
            <label htmlFor="contact-email" className="form-label-dark">Campus Email</label>
            <input
              id="contact-email"
              name="email"
              type="email"
              required
              className="form-control-dark"
              placeholder="musa@student.ac.ke"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>

          <div className="mb-4">
            <label htmlFor="contact-message" className="form-label-dark">Your Message</label>
            <textarea
              id="contact-message"
              name="message"
              required
              rows={4}
              className="form-control-dark"
              placeholder="How can our team help you?"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-lime w-100 justify-content-center py-3"
            style={{ fontSize: '0.92rem', letterSpacing: '1.5px', fontWeight: '800' }}
          >
            {loading ? (
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
            ) : null}
            {loading ? 'SENDING MESSAGE...' : <>SEND MESSAGE <i className="bi bi-arrow-up-right ms-1"></i></>}
          </button>
        </form>
      </div>
    </div>
  );
}
