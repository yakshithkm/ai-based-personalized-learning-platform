import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../context/LanguageContext';

const NAME_MAX = 80;
const EXAMS = ['NEET', 'JEE', 'CET'];
const FOCUSABLE = 'input:not([disabled]), select:not([disabled]), button:not([disabled])';

// Mounted only while open, so the draft always starts from the current profile.
const EditProfileModal = ({ user, memberSince, onSave, onClose }) => {
  const { t } = useTranslation();
  const { language, languages } = useLanguage();
  const [initial] = useState(() => ({
    name: (user?.name || '').trim(),
    targetExam: user?.targetExam || 'JEE',
    preferredLanguage: language,
  }));
  const [draft, setDraft] = useState(initial);
  const [showError, setShowError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const dialogRef = useRef(null);
  const nameRef = useRef(null);
  const savingRef = useRef(false);

  const name = draft.name.trim();
  const changes = Object.fromEntries(
    Object.entries({ ...draft, name }).filter(([key, value]) => value !== initial[key])
  );
  const dirty = Object.keys(changes).length > 0;
  const nameError = !name
    ? t('profile.edit.nameRequired')
    : name.length > NAME_MAX && name !== initial.name
      ? t('profile.edit.nameTooLong', { max: NAME_MAX })
      : '';

  const update = (key) => (event) => {
    setDraft((current) => ({ ...current, [key]: event.target.value }));
    setConfirming(false);
  };

  const requestClose = () => {
    if (savingRef.current) return;
    if (dirty) setConfirming(true);
    else onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    if (savingRef.current || !dirty) return;
    if (nameError) {
      setShowError(true);
      nameRef.current?.focus();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setConfirming(false);
    try {
      await onSave(changes);
      onClose();
    } catch {
      // The caller has rolled back and shown a toast; keep the draft so it can be retried.
      savingRef.current = false;
      setSaving(false);
      nameRef.current?.focus();
    }
  };

  // Focus the first field on open and hand focus back to the trigger on close.
  useEffect(() => {
    const trigger = document.activeElement;
    nameRef.current?.focus();
    return () => trigger?.focus?.();
  }, []);

  // Escape and the Tab trap listen on the document, so they still work if focus drops to <body>.
  const keyHandler = useRef(null);
  keyHandler.current = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (confirming) setConfirming(false);
      else requestClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = Array.from(dialogRef.current.querySelectorAll(FOCUSABLE));
    const first = items[0];
    const last = items[items.length - 1];
    const outside = !dialogRef.current.contains(document.activeElement);
    if (event.shiftKey && (outside || document.activeElement === first)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && (outside || document.activeElement === last)) {
      event.preventDefault();
      first?.focus();
    }
  };
  useEffect(() => {
    const onKeyDown = (event) => keyHandler.current(event);
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  // Warn before a reload or tab close throws the draft away.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const invalid = showError && Boolean(nameError);

  return createPortal(
    <div
      className="admin-modal-backdrop fc-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && requestClose()}
    >
      <div ref={dialogRef} className="admin-modal edit-profile-modal" role="dialog" aria-modal="true" aria-labelledby="edit-profile-title">
        <h3 id="edit-profile-title">{t('profile.editProfile')}</h3>
        <form onSubmit={submit} noValidate>
          <div className="edit-profile-preview">
            <span className="profile-avatar-lg" aria-hidden="true">{(name || 'U').charAt(0).toUpperCase()}</span>
            <strong>{name}</strong>
          </div>

          <label className="fc-field">
            <span>{t('profile.edit.name')}</span>
            <input
              ref={nameRef}
              type="text"
              autoComplete="name"
              required
              maxLength={NAME_MAX}
              readOnly={saving}
              value={draft.name}
              onChange={update('name')}
              onBlur={() => dirty && setShowError(true)}
              aria-invalid={invalid}
              aria-describedby={invalid ? 'edit-profile-name-error' : undefined}
            />
          </label>
          {invalid && <p id="edit-profile-name-error" className="error-text" role="alert">{nameError}</p>}

          <div className="fc-field">
            <label htmlFor="edit-profile-email">{t('profile.edit.email')}</label>
            <input id="edit-profile-email" type="email" disabled value={user?.email || ''} aria-describedby="edit-profile-email-hint" />
            <small id="edit-profile-email-hint">{t('profile.edit.emailHint')}</small>
          </div>

          <div className="fc-field">
            <label htmlFor="edit-profile-exam">{t('profile.edit.exam')}</label>
            <select id="edit-profile-exam" value={draft.targetExam} onChange={update('targetExam')} disabled={saving} aria-describedby="edit-profile-exam-hint">
              {EXAMS.map((exam) => <option key={exam} value={exam}>{exam}</option>)}
            </select>
            <small id="edit-profile-exam-hint">{t('profile.edit.examHint')}</small>
          </div>

          <label className="fc-field">
            <span>{t('profile.edit.language')}</span>
            <select value={draft.preferredLanguage} onChange={update('preferredLanguage')} disabled={saving}>
              {languages.map((entry) => <option key={entry.code} value={entry.code} lang={entry.code}>{entry.nativeName}</option>)}
            </select>
          </label>

          {memberSince && (
            <div className="fc-field">
              <span>{t('profile.edit.memberSince')}</span>
              <div>{memberSince}</div>
            </div>
          )}

          {confirming ? (
            <div role="alert">
              <p>{t('profile.edit.discardPrompt')}</p>
              <div className="admin-modal-actions">
                <button type="button" className="outline-btn" onClick={onClose}>{t('profile.edit.discard')}</button>
                <button type="button" className="solid-btn" onClick={() => { setConfirming(false); nameRef.current?.focus(); }}>
                  {t('profile.edit.keepEditing')}
                </button>
              </div>
            </div>
          ) : (
            <div className="admin-modal-actions">
              <button type="button" className="outline-btn" onClick={requestClose} disabled={saving}>{t('profile.edit.cancel')}</button>
              <button type="submit" className="solid-btn" disabled={saving || !dirty}>
                {saving ? t('profile.edit.saving') : t('profile.edit.save')}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>,
    document.body
  );
};

export default EditProfileModal;