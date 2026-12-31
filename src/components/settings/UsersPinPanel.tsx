import { useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  addManagedUser,
  deleteManagedUser,
  getManagedUsers,
  PIN_LENGTH,
  resetManagedUserPin,
  updateManagedUser,
  type ManagedUserRecord,
} from '../../services/authService';
import type { UserRole } from '../../types/auth';
import { ConfirmModal } from '../ui/ConfirmModal';

type ModalState =
  | { kind: 'none' }
  | { kind: 'add' }
  | { kind: 'edit'; user: ManagedUserRecord }
  | { kind: 'pin'; user: ManagedUserRecord };

export function UsersPinPanel() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState<ManagedUserRecord[]>(() => getManagedUsers());
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [modal, setModal] = useState<ModalState>({ kind: 'none' });
  const [deleteTarget, setDeleteTarget] = useState<ManagedUserRecord | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [role, setRole] = useState<UserRole>('cashier');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  const reloadUsers = () => {
    setUsers(getManagedUsers());
  };

  const resetForm = () => {
    setName('');
    setTitle('');
    setRole('cashier');
    setPin('');
    setConfirmPin('');
    setShowPin(false);
  };

  const openAddModal = () => {
    resetForm();
    setModal({ kind: 'add' });
  };

  const openEditModal = (target: ManagedUserRecord) => {
    setName(target.name);
    setTitle(target.title);
    setRole(target.role);
    setPin('');
    setConfirmPin('');
    setShowPin(false);
    setModal({ kind: 'edit', user: target });
  };

  const openPinModal = (target: ManagedUserRecord) => {
    setPin('');
    setConfirmPin('');
    setShowPin(false);
    setModal({ kind: 'pin', user: target });
  };

  const handleCloseModal = () => {
    setModal({ kind: 'none' });
    resetForm();
  };

  const handlePinInput = (value: string, setter: (v: string) => void) => {
    const digits = value.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setter(digits);
  };

  const handleSubmitAdd = () => {
    if (pin !== confirmPin) {
      showToast('Konfirmasi PIN tidak cocok.', 'warning');
      return;
    }
    const result = addManagedUser({ name, title, role, pin });
    if (!result.ok) {
      showToast(result.message, 'warning');
      return;
    }
    reloadUsers();
    handleCloseModal();
    showToast(`Pengguna ${result.user.displayLabel} berhasil ditambahkan.`, 'success');
  };

  const handleSubmitEdit = () => {
    if (modal.kind !== 'edit') return;
    const result = updateManagedUser(modal.user.id, { name, title, role });
    if (!result.ok) {
      showToast(result.message, 'warning');
      return;
    }
    reloadUsers();
    handleCloseModal();
    showToast(`Data ${result.user.displayLabel} berhasil diperbarui.`, 'success');
  };

  const handleSubmitPin = () => {
    if (modal.kind !== 'pin') return;
    if (pin !== confirmPin) {
      showToast('Konfirmasi PIN baru tidak cocok.', 'warning');
      return;
    }
    const result = resetManagedUserPin(modal.user.id, pin);
    if (!result.ok) {
      showToast(result.message, 'warning');
      return;
    }
    reloadUsers();
    handleCloseModal();
    showToast(`PIN untuk ${result.user.displayLabel} berhasil diubah.`, 'success');
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const result = deleteManagedUser(deleteTarget.id, currentUser?.id);
    if (!result.ok) {
      showToast(result.message, 'warning');
      setDeleteTarget(null);
      return;
    }
    reloadUsers();
    showToast(`Pengguna ${deleteTarget.displayLabel} telah dihapus.`, 'success');
    setDeleteTarget(null);
  };

  const supervisorCount = users.filter((u) => u.role === 'supervisor').length;
  const cashierCount = users.filter((u) => u.role === 'cashier').length;
  const filteredUsers =
    roleFilter === 'all' ? users : users.filter((u) => u.role === roleFilter);

  return (
    <section className="lg:col-span-9 space-y-5">
      <div className="bg-white rounded-2xl border border-[#E9E4F5] p-5 sm:p-6 space-y-5 shadow-sm">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
              <Users className="w-[18px] h-[18px]" />
            </span>
            <div>
              <h2 className="text-[15px] font-bold text-[#1F1633]">Pengguna &amp; PIN</h2>
              <p className="text-xs text-[#6B6080]">
                Tambah kasir atau supervisor, ubah profil, dan reset PIN login ({PIN_LENGTH} digit).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs sm:text-sm font-bold shadow-[0_6px_14px_-4px_rgba(109,40,217,0.45)] transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Pengguna</span>
          </button>
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'all' as const, label: 'Semua', count: users.length },
            { id: 'cashier' as const, label: 'Kasir', count: cashierCount },
            { id: 'supervisor' as const, label: 'Supervisor', count: supervisorCount },
          ].map((tab) => {
            const active = roleFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#6D28D9] text-white shadow-sm'
                    : 'bg-[#F8F7FC] text-[#6B6080] border border-[#E9E4F5] hover:border-[#6D28D9]/40 hover:text-[#5B21B6]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`min-w-[20px] h-[18px] px-1.5 rounded-full text-[10.5px] font-bold inline-flex items-center justify-center tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-[#E9E4F5] text-[#2E1065]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Daftar Pengguna */}
        <div className="space-y-2.5">
          {filteredUsers.map((entry) => {
            const isSupervisor = entry.role === 'supervisor';
            const isCurrent = currentUser?.id === entry.id;
            const isLastSupervisor = isSupervisor && supervisorCount <= 1;

            return (
              <div
                key={entry.id}
                className="rounded-xl border border-[#E9E4F5] bg-[#F8F7FC]/60 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {entry.avatarUrl ? (
                    <img
                      src={entry.avatarUrl}
                      alt={entry.displayLabel}
                      className="w-10 h-10 rounded-full object-cover border border-[#E5C158]/70 shrink-0"
                    />
                  ) : (
                    <span className="w-10 h-10 rounded-full bg-[#F3E8FF] text-[#6D28D9] border border-[#E9E4F5] flex items-center justify-center text-xs font-bold shrink-0">
                      {entry.initials}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-[#1F1633] truncate">
                        {entry.name}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          isSupervisor
                            ? 'bg-[#FEF3C7] text-[#B45309]'
                            : 'bg-[#F3E8FF] text-[#6D28D9]'
                        }`}
                      >
                        {isSupervisor && <ShieldCheck className="w-3 h-3" />}
                        {isSupervisor ? 'Supervisor' : 'Kasir'}
                      </span>
                      {isCurrent && (
                        <span className="px-2 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] text-[10.5px] font-bold">
                          Aktif
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6B6080] truncate">
                      {entry.title} • PIN: <span className="font-mono tracking-widest">••••••</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => openPinModal(entry)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E9E4F5] bg-white hover:bg-[#F3E8FF] hover:border-[#6D28D9]/40 text-xs font-semibold text-[#5B21B6] transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Ubah PIN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(entry)}
                    title="Edit pengguna"
                    aria-label={`Edit ${entry.name}`}
                    className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white hover:bg-[#F3E8FF] text-[#6B6080] hover:text-[#6D28D9] flex items-center justify-center transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(entry)}
                    disabled={isCurrent || isLastSupervisor}
                    title={
                      isCurrent
                        ? 'Tidak dapat menghapus akun yang sedang login'
                        : isLastSupervisor
                          ? 'Minimal 1 supervisor harus aktif'
                          : 'Hapus pengguna'
                    }
                    aria-label={`Hapus ${entry.name}`}
                    className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white hover:bg-[#FEE2E2] text-[#6B6080] hover:text-[#BE123C] flex items-center justify-center transition-colors disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal Tambah / Edit / Ubah PIN */}
      {modal.kind !== 'none' && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={handleCloseModal}
          className="fixed inset-0 z-[70] bg-[#1F1633]/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
                  {modal.kind === 'add' ? (
                    <UserPlus className="w-4 h-4" />
                  ) : modal.kind === 'edit' ? (
                    <Pencil className="w-4 h-4" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                </span>
                <div>
                  <h3 className="text-base font-bold text-[#1F1633]">
                    {modal.kind === 'add'
                      ? 'Tambah Pengguna Baru'
                      : modal.kind === 'edit'
                        ? 'Edit Pengguna'
                        : `Ubah PIN — ${modal.user.name}`}
                  </h3>
                  <p className="text-xs text-[#6B6080]">
                    {modal.kind === 'pin'
                      ? `Masukkan PIN baru sebanyak ${PIN_LENGTH} digit angka.`
                      : 'Perubahan langsung berlaku pada layar login.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                aria-label="Tutup modal"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#6B6080] hover:bg-[#F8F7FC]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(modal.kind === 'add' || modal.kind === 'edit') && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="user-modal-name"
                    className="block text-xs font-semibold text-[#1F1633]"
                  >
                    Nama <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    id="user-modal-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Sari"
                    className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3.5 py-2.5 text-sm text-[#1F1633] focus:outline-none focus:border-[#6D28D9]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="user-modal-title"
                    className="block text-xs font-semibold text-[#1F1633]"
                  >
                    Label / Jabatan
                  </label>
                  <input
                    id="user-modal-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={role === 'supervisor' ? 'Supervisor' : 'Kasir 3'}
                    className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3.5 py-2.5 text-sm text-[#1F1633] focus:outline-none focus:border-[#6D28D9]"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-[#1F1633]">Role</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['cashier', 'supervisor'] as const).map((r) => {
                      const active = role === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setRole(r)}
                          className={`py-2 px-3 rounded-xl border text-xs font-bold transition-colors ${
                            active
                              ? 'border-[#6D28D9] bg-[#F3E8FF] text-[#6D28D9]'
                              : 'border-[#E9E4F5] bg-white text-[#6B6080] hover:text-[#1F1633]'
                          }`}
                        >
                          {r === 'supervisor' ? 'Supervisor' : 'Kasir'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {(modal.kind === 'add' || modal.kind === 'pin') && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="user-modal-pin"
                    className="block text-xs font-semibold text-[#1F1633]"
                  >
                    {modal.kind === 'pin' ? 'PIN Baru (6 digit)' : 'PIN Login (6 digit)'}{' '}
                    <span className="text-[#BE123C]">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="user-modal-pin"
                      type={showPin ? 'text' : 'password'}
                      inputMode="numeric"
                      value={pin}
                      onChange={(e) => handlePinInput(e.target.value, setPin)}
                      placeholder="••••••"
                      className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] pl-3.5 pr-10 py-2.5 text-sm font-mono tracking-widest text-[#1F1633] focus:outline-none focus:border-[#6D28D9]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((prev) => !prev)}
                      aria-label={showPin ? 'Sembunyikan PIN' : 'Lihat PIN'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B6080] hover:text-[#1F1633]"
                    >
                      {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="user-modal-pin-confirm"
                    className="block text-xs font-semibold text-[#1F1633]"
                  >
                    Ulangi PIN <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    id="user-modal-pin-confirm"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    value={confirmPin}
                    onChange={(e) => handlePinInput(e.target.value, setConfirmPin)}
                    placeholder="••••••"
                    className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3.5 py-2.5 text-sm font-mono tracking-widest text-[#1F1633] focus:outline-none focus:border-[#6D28D9]"
                  />
                </div>
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-xs font-semibold text-[#1F1633]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={
                  modal.kind === 'add'
                    ? handleSubmitAdd
                    : modal.kind === 'edit'
                      ? handleSubmitEdit
                      : handleSubmitPin
                }
                className="px-5 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs font-bold shadow-sm transition-colors"
              >
                {modal.kind === 'add'
                  ? 'Simpan Pengguna'
                  : modal.kind === 'edit'
                    ? 'Simpan Perubahan'
                    : 'Simpan PIN Baru'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        variant="danger"
        title="Hapus Pengguna?"
        description={
          deleteTarget
            ? `Akun ${deleteTarget.displayLabel} akan dihapus dari daftar login perangkat ini.`
            : ''
        }
        confirmLabel="Hapus Pengguna"
        cancelLabel="Batal"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
