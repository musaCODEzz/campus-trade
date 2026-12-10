import { useState } from 'react';

export default function PasswordInput({
  id,
  name,
  value,
  onChange,
  placeholder,
  autoComplete,
  required = true,
  minLength,
  ariaDescribedBy,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="ct-password-wrap">
      <input
        id={id}
        name={name || id}
        type={visible ? 'text' : 'password'}
        required={required}
        minLength={minLength}
        className="form-control-dark ct-password-input"
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        aria-describedby={ariaDescribedBy}
      />
      <button
        type="button"
        className="ct-eye-btn"
        aria-pressed={visible}
        aria-label={visible ? 'Hide password' : 'Show password'}
        onClick={() => setVisible((prev) => !prev)}
      >
        <i className={`bi ${visible ? 'bi-eye-slash' : 'bi-eye'}`} aria-hidden="true"></i>
      </button>
    </div>
  );
}
