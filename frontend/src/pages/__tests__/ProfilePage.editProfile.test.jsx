import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProfilePage from '../ProfilePage';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { ToastProvider } from '../../context/ToastContext';

const get = vi.fn();
const patch = vi.fn();
vi.mock('../../api/client', () => ({
  default: { get: (...args) => get(...args), patch: (...args) => patch(...args), post: vi.fn() },
}));

const user = { _id: 'u1', name: 'Aditi Rao', email: 'neet@learning.com', targetExam: 'NEET', createdAt: '2026-01-10T00:00:00Z' };

// Stands in for the app shell, which reads the name from the auth store.
const ShellName = () => <p data-testid="shell-name">{useAuth().user?.name}</p>;

const openDialog = async () => {
  render(
    <MemoryRouter>
      <AuthProvider>
        <ToastProvider>
          <ShellName />
          <ProfilePage />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  );
  await waitFor(() => expect(screen.getByTestId('shell-name')).toHaveTextContent('Aditi Rao'));
  const trigger = await screen.findByRole('button', { name: 'Edit Profile' });
  trigger.focus();
  fireEvent.click(trigger);
  return trigger;
};

const nameInput = () => screen.getByRole('textbox', { name: 'Name' });
const saveButton = () => screen.getByRole('button', { name: 'Save changes' });
const type = (value) => fireEvent.change(nameInput(), { target: { value } });

describe('Edit Profile', () => {
  beforeEach(() => {
    localStorage.setItem('token', 'test');
    patch.mockReset();
    get.mockImplementation((url) =>
      Promise.resolve({ data: url === '/auth/profile' ? { user } : { performance: { totalAttempts: 0 } } })
    );
  });

  it('opens with current values, a read-only email, and focus on the name', async () => {
    await openDialog();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(nameInput()).toHaveValue('Aditi Rao');
    expect(nameInput()).toHaveFocus();
    expect(screen.getByRole('textbox', { name: 'Email' })).toBeDisabled();
    expect(saveButton()).toBeDisabled();
  });

  it('shows an inline error for a blank name and does not call the API', async () => {
    await openDialog();
    type('   ');
    fireEvent.click(saveButton());
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your name.');
    expect(nameInput()).toHaveAttribute('aria-invalid', 'true');
    expect(patch).not.toHaveBeenCalled();
  });

  it('saves trimmed changes, updates the header and shell at once, and restores focus', async () => {
    let finish;
    patch.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const trigger = await openDialog();
    type('  Aditi R  ');
    fireEvent.click(saveButton());

    expect(patch).toHaveBeenCalledWith('/auth/profile', { name: 'Aditi R' });
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(screen.getByTestId('shell-name')).toHaveTextContent('Aditi R');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Aditi R');

    finish({ data: { user: { ...user, name: 'Aditi R' } } });
    expect(await screen.findByText('Profile updated')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('rolls back, shows an error toast and keeps the draft when saving fails', async () => {
    patch.mockRejectedValue({});
    await openDialog();
    type('New Name');
    fireEvent.click(saveButton());

    expect(await screen.findByText("Couldn't save your profile. Please try again.")).toBeInTheDocument();
    expect(screen.getByTestId('shell-name')).toHaveTextContent('Aditi Rao');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Aditi Rao');
    expect(nameInput()).toHaveValue('New Name');
    expect(saveButton()).toBeEnabled();
  });

  it('closes on Escape, asking first when there are unsaved changes', async () => {
    await openDialog();
    type('Changed');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByText('Discard your unsaved changes?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps Tab focus inside the dialog', async () => {
    await openDialog();
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    cancel.focus(); // last enabled control while nothing has changed
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(nameInput()).toHaveFocus();
  });
});