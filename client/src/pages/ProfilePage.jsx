import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  KeyRound,
  UserCheck,
  Camera,
  Trash2,
  Upload,
  Eye,
  EyeOff,
  X,
  CalendarDays,
  Mail,
  AlertTriangle,
} from 'lucide-react';
import { attendanceService, profileService } from '../services/hrService';
import { authService } from '../services/authService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import FormInput from '../components/FormInput';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import UserAvatar from '../components/UserAvatar';
import {
  formatDDMMYYYY,
  formatISTTime,
  getErrorMessage,
  toInputDate,
} from '../utils/formatters';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Compresses/resizes large images client-side to max 512px dimension while preserving format.
 */
const compressAvatarImage = (file) =>
  new Promise((resolve) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      const maxDim = 512;
      let { width, height } = img;
      if (width <= maxDim && height <= maxDim && file.size <= 350 * 1024) {
        resolve(file);
        return;
      }
      if (width > height) {
        if (width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        }
      } else if (height > maxDim) {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      const outType = file.type === 'image/png' ? 'image/png' : 'image/webp';
      const outExt = outType === 'image/png' ? '.png' : '.webp';
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const baseName = (file.name || 'avatar').replace(/\.[^.]+$/, '');
          resolve(new File([blob], `${baseName}${outExt}`, { type: outType }));
        },
        outType,
        0.85
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(file);
    };
    img.src = objUrl;
  });

const ProfilePage = () => {
  const { refreshUser, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    address: '',
    dateOfBirth: '',
    emergencyContact: '',
    bio: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Avatar state
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [removingAvatar, setRemovingAvatar] = useState(false);

  // Change password state
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });
  const [savingPassword, setSavingPassword] = useState(false);

  // Admin login email update state
  const [adminEmailForm, setAdminEmailForm] = useState({
    adminEmail: '',
    currentPassword: '',
  });
  const [showEmailPw, setShowEmailPw] = useState(false);
  const [savingAdminEmail, setSavingAdminEmail] = useState(false);

  // Today's daily attendance/holiday status
  const [todaySession, setTodaySession] = useState(null);
  const clockOffsetRef = useRef(0);
  const [serverNowMs, setServerNowMs] = useState(() => Date.now());

  const loadTodayStatus = useCallback(async () => {
    try {
      const todayData = await attendanceService.getToday();
      setTodaySession(todayData);
      if (todayData?.serverTime) {
        const ms = new Date(todayData.serverTime).getTime();
        if (!Number.isNaN(ms)) {
          clockOffsetRef.current = ms - Date.now();
          setServerNowMs(ms);
        }
      }
    } catch {
      // Non-blocking: profile still renders even if attendance status fails
    }
  }, []);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const data = await profileService.get();
      setProfile(data);
      setForm({
        fullName: data.employee?.fullName || data.user?.name || '',
        phone: data.employee?.phone || data.user?.mobile || '',
        address: data.employee?.address || '',
        dateOfBirth: toInputDate(data.employee?.dateOfBirth),
        emergencyContact: data.employee?.emergencyContact || '',
        bio: data.employee?.bio || '',
      });
      setAdminEmailForm((prev) => ({
        ...prev,
        adminEmail: data.user?.email || '',
      }));
      await loadTodayStatus();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load profile.'));
    } finally {
      setLoading(false);
    }
  }, [toast, loadTodayStatus]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    const timer = setInterval(() => {
      setServerNowMs(Date.now() + clockOffsetRef.current);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileSelected = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Invalid format. Only JPG, JPEG, PNG, and WEBP images are allowed.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error('Image size must be 5 MB or smaller.');
      e.target.value = '';
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const clearPreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl('');
    setUploadProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadAvatar = async () => {
    if (!selectedFile) return;
    setUploadingAvatar(true);
    setUploadProgress(0);
    try {
      const optimized = await compressAvatarImage(selectedFile);
      const res = await profileService.uploadAvatar(optimized, (evt) => {
        if (evt.total) {
          setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      });
      setProfile(res.data);
      clearPreview();
      await refreshUser();
      toast.success('Profile picture updated successfully.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to upload profile picture.'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setRemovingAvatar(true);
    try {
      const res = await profileService.removeAvatar();
      setProfile(res.data);
      clearPreview();
      await refreshUser();
      toast.success('Profile picture removed.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to remove profile picture.'));
    } finally {
      setRemovingAvatar(false);
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (!form.fullName.trim()) {
      toast.error('Full name cannot be empty.');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await profileService.update({
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        dateOfBirth: form.dateOfBirth || null,
        emergencyContact: form.emergencyContact.trim(),
        bio: form.bio.trim(),
      });
      setProfile(res.data);
      await refreshUser();
      toast.success('Profile updated successfully.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    if (!pwForm.currentPassword) {
      toast.error('Current password is required.');
      return;
    }
    if (pwForm.newPassword.length < 8) {
      toast.error('New password must be at least 8 characters long.');
      return;
    }
    if (!/[A-Za-z]/.test(pwForm.newPassword) || !/\d/.test(pwForm.newPassword)) {
      toast.error('New password must contain at least one letter and one number.');
      return;
    }
    if (pwForm.newPassword === pwForm.currentPassword) {
      toast.error('New password must be different from your current password.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await authService.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
        confirmPassword: pwForm.confirmPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success(res.message || 'Password changed successfully. Please sign in again.');
      if (res.data?.requiresReLogin) {
        await logout();
        navigate(isAdmin ? '/hr/login' : '/employee/login', { replace: true });
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleAdminEmailSave = async (e) => {
    e.preventDefault();
    const nextEmail = adminEmailForm.adminEmail.trim().toLowerCase();
    if (!nextEmail || !/^\S+@\S+\.\S+$/.test(nextEmail)) {
      toast.error('Please enter a valid email address.');
      return;
    }
    if (!adminEmailForm.currentPassword) {
      toast.error('Current password is required to change your login email.');
      return;
    }
    setSavingAdminEmail(true);
    try {
      const res = await profileService.update({
        adminEmail: nextEmail,
        currentPassword: adminEmailForm.currentPassword,
      });
      setProfile(res.data);
      setAdminEmailForm({
        adminEmail: res.data?.user?.email || nextEmail,
        currentPassword: '',
      });
      await refreshUser();
      toast.success('Admin login email updated successfully.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update login email.'));
    } finally {
      setSavingAdminEmail(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading profile..." />;
  }

  const userInfo = profile?.user;
  const employee = profile?.employee;
  const displayName = employee?.fullName || userInfo?.name || '';
  const currentAvatarUrl = userInfo?.avatarUrl || employee?.avatarUrl || '';

  // Compute today's daily status pill & message in Asia/Kolkata (IST)
  const getTodayDailyStatus = () => {
    if (!todaySession) return null;
    const rec = todaySession.record;
    const dayMeta = todaySession.dayMeta;
    const holiday = todaySession.holiday;

    if (rec?.sessionState === 'Working') {
      return {
        label: 'WORKING',
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        detail: `Checked in at ${rec.checkInAt ? formatISTTime(rec.checkInAt) : rec.checkInTime || '—'} IST`,
      };
    }
    if (rec?.sessionState === 'On Break') {
      return {
        label: 'ON BREAK',
        badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
        detail: `Checked in at ${rec.checkInAt ? formatISTTime(rec.checkInAt) : rec.checkInTime || '—'} IST — currently on break`,
      };
    }
    if (rec?.sessionState === 'Completed') {
      return {
        label: 'CHECKED OUT',
        badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
        detail: `In: ${rec.checkInAt ? formatISTTime(rec.checkInAt) : rec.checkInTime || '—'} • Out: ${rec.checkOutAt ? formatISTTime(rec.checkOutAt) : rec.checkOutTime || '—'} IST`,
      };
    }
    if (rec?.status === 'Absent') {
      return {
        label: 'ABSENT',
        badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
        detail: rec.notes || 'Marked absent for today.',
      };
    }
    if (dayMeta?.isPaidHoliday && holiday) {
      const isFestival =
        holiday.category === 'Festival Holiday' ||
        holiday.category === 'Optional Holiday' ||
        holiday.category === 'Maharashtra Government Holiday';
      return {
        label: isFestival ? 'FESTIVAL HOLIDAY' : 'COMPANY HOLIDAY',
        badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
        detail: `OFF — ${holiday.nameEn}${holiday.nameMr ? ` (${holiday.nameMr})` : ''}`,
      };
    }
    if (dayMeta?.isWeeklyOff) {
      return {
        label: 'WEEKLY OFF',
        badgeClass: 'bg-slate-200 text-slate-800 border-slate-300',
        detail: 'OFF — Saturday / Sunday weekly holiday',
      };
    }
    if (todaySession.hasEmployeeProfile) {
      return {
        label: 'NOT CHECKED IN YET',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        detail: todaySession.schedule
          ? `Working day • Office hours ${todaySession.schedule.openTime}–${todaySession.schedule.closeTime} IST`
          : 'Working day — please check in from the dashboard.',
      };
    }
    return {
      label: 'WORKING DAY',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      detail: todaySession.schedule
        ? `Office hours ${todaySession.schedule.openTime}–${todaySession.schedule.closeTime} IST`
        : 'Normal office working day.',
    };
  };

  const todayStatus = getTodayDailyStatus();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">My Profile</h2>
        <p className="mt-0.5 text-sm text-slate-500">
          Manage your profile picture, personal contact details, and account security.
        </p>
      </div>

      {/* Header Summary + Profile Picture Card */}
      <div className="card p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            <div className="relative">
              <UserAvatar
                name={displayName}
                src={previewUrl || currentAvatarUrl}
                size="xl"
                className="ring-2 ring-slate-200"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-white shadow-md ring-2 ring-white transition-colors hover:bg-brand-700"
                title={currentAvatarUrl ? 'Change profile picture' : 'Upload profile picture'}
                aria-label="Select profile picture"
              >
                <Camera className="h-4 w-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                onChange={handleFileSelected}
                className="hidden"
              />
            </div>

            <div className="text-center sm:text-left">
              <h3 className="text-lg font-semibold text-slate-900">{displayName}</h3>
              <p className="text-sm text-slate-500">{userInfo?.email}</p>
              <div className="mt-2 flex flex-wrap justify-center gap-2 sm:justify-start">
                <StatusBadge
                  status={userInfo?.role}
                  label={userInfo?.role === 'admin' ? 'Administrator / HR' : 'Employee'}
                />
                {employee && <StatusBadge status={employee.employmentStatus} />}
              </div>

              {/* Avatar Controls */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                {selectedFile ? (
                  <>
                    <button
                      type="button"
                      onClick={handleUploadAvatar}
                      disabled={uploadingAvatar}
                      className="btn-primary px-3 py-1.5 text-xs"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingAvatar ? `Uploading ${uploadProgress}%` : 'Save Picture'}
                    </button>
                    <button
                      type="button"
                      onClick={clearPreview}
                      disabled={uploadingAvatar}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      <X className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      {currentAvatarUrl ? 'Change Picture' : 'Upload Picture'}
                    </button>
                    {currentAvatarUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveAvatar}
                        disabled={removingAvatar}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {removingAvatar ? 'Removing...' : 'Remove'}
                      </button>
                    )}
                  </>
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">
                JPG, JPEG, PNG, or WEBP &bull; Max 5 MB (auto-resized before upload)
              </p>
              {uploadingAvatar && (
                <div className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-brand-600 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          {employee && (
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-xs sm:text-right">
              <div>
                <p className="text-slate-400">Employee ID</p>
                <p className="mt-0.5 font-mono font-semibold text-slate-800">{employee.employeeId}</p>
              </div>
              <div>
                <p className="text-slate-400">Department</p>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {employee.department?.name || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Designation</p>
                <p className="mt-0.5 font-semibold text-slate-800">{employee.designation}</p>
              </div>
              <div>
                <p className="text-slate-400">Joined</p>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {formatDDMMYYYY(employee.joiningDate)}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Today's Daily Status Banner (IST) */}
      {todayStatus && (
        <div className="card flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-slate-900">Today&apos;s Status</p>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${todayStatus.badgeClass}`}
                >
                  {todayStatus.label}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">{todayStatus.detail}</p>
            </div>
          </div>
          <div className="text-left text-xs text-slate-500 sm:text-right">
            <p className="font-mono font-semibold text-slate-800">
              {todaySession?.displayDate || formatDDMMYYYY(serverNowMs)}
            </p>
            <p className="font-mono text-[11px] text-slate-500">
              {formatISTTime(serverNowMs, true)} IST
            </p>
          </div>
        </div>
      )}

      {/* Generated Login Identifier Warning */}
      {userInfo?.isGeneratedLogin && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Login Identifier Notice</p>
            <p className="mt-0.5">
              Your login ID <span className="font-mono font-semibold">{userInfo.email}</span> is a
              generated username, not a verified Gmail inbox.
              {userInfo.verifiedEmail ? (
                <>
                  {' '}
                  Password reset OTPs are sent to your verified contact email{' '}
                  <span className="font-mono font-semibold">{userInfo.verifiedEmail}</span>.
                </>
              ) : (
                ' Contact HR to attach a verified real email address for OTP password resets.'
              )}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Editable Personal Info */}
        <div className="card p-6 lg:col-span-2">
          <div className="mb-5 flex items-center gap-2.5">
            <UserCheck className="h-5 w-5 text-brand-600" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">Edit Profile</h3>
              <p className="text-xs text-slate-500">
                Email, role, employee ID, and department can only be modified by an authorized
                administrator.
              </p>
            </div>
          </div>

          <form onSubmit={handleProfileSave} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              label="Full Name"
              name="fullName"
              value={form.fullName}
              onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
              required
            />
            <FormInput
              label="Work Email (Read-only)"
              name="email"
              value={userInfo?.email || ''}
              helperText={
                isAdmin
                  ? 'Use the "Admin Login Email" section below to change your login email.'
                  : 'Email changes require verification via HR.'
              }
              disabled
            />
            <FormInput
              label="Mobile Number"
              name="phone"
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              placeholder="+91 98765 00000"
            />
            <FormInput
              label="Date of Birth"
              name="dateOfBirth"
              type="date"
              value={form.dateOfBirth}
              onChange={(e) => setForm((p) => ({ ...p, dateOfBirth: e.target.value }))}
              disabled={!employee}
            />
            <FormInput
              label="Emergency Contact"
              name="emergencyContact"
              value={form.emergencyContact}
              onChange={(e) => setForm((p) => ({ ...p, emergencyContact: e.target.value }))}
              placeholder="Name & phone number"
              className="sm:col-span-2"
              disabled={!employee}
            />
            <FormInput
              label="Address"
              name="address"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              placeholder="City, State"
              className="sm:col-span-2"
              disabled={!employee}
            />
            <FormInput
              label="Short Bio"
              name="bio"
              type="textarea"
              rows={3}
              value={form.bio}
              onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
              className="sm:col-span-2"
              disabled={!employee}
            />
            <div className="flex justify-end sm:col-span-2">
              <button type="submit" disabled={savingProfile} className="btn-primary">
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>

        {/* Security & Password */}
        <div className="card p-6">
          <div className="mb-5 flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-brand-600" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">Security &amp; Password</h3>
              <p className="text-xs text-slate-500">Changing your password signs out old sessions.</p>
            </div>
          </div>

          <form onSubmit={handlePasswordSave} className="space-y-4">
            {[
              { key: 'current', name: 'currentPassword', label: 'Current Password' },
              {
                key: 'next',
                name: 'newPassword',
                label: 'New Password',
                helper: 'At least 8 characters with letters and numbers.',
              },
              { key: 'confirm', name: 'confirmPassword', label: 'Confirm New Password' },
            ].map((field) => (
              <div key={field.name}>
                <label
                  htmlFor={`pw-${field.name}`}
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  {field.label}
                  <span className="ml-0.5 text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    id={`pw-${field.name}`}
                    name={field.name}
                    type={showPw[field.key] ? 'text' : 'password'}
                    value={pwForm[field.name]}
                    onChange={(e) => setPwForm((p) => ({ ...p, [field.name]: e.target.value }))}
                    required
                    className="block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 pr-10 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((p) => ({ ...p, [field.key]: !p[field.key] }))}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    aria-label={showPw[field.key] ? 'Hide password' : 'Show password'}
                  >
                    {showPw[field.key] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {field.helper && <p className="mt-1 text-xs text-slate-500">{field.helper}</p>}
              </div>
            ))}

            <button type="submit" disabled={savingPassword} className="btn-primary w-full">
              {savingPassword ? 'Updating...' : 'Change Password'}
            </button>
          </form>

          <div className="mt-6 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              Passwords are hashed with bcrypt. Existing JWT tokens are invalidated automatically
              after a password change or reset.
            </span>
          </div>
        </div>
      </div>

      {/* Admin Login Email Management */}
      {isAdmin && (
        <div className="card p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <Mail className="h-5 w-5 text-brand-600" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">Admin Login Email</h3>
              <p className="text-xs text-slate-500">
                Change your administrator login email after confirming your current password.
                {userInfo?.verifiedEmail && userInfo.verifiedEmail !== userInfo.email && (
                  <>
                    {' '}
                    Current verified OTP contact email:{' '}
                    <span className="font-mono font-medium text-slate-700">
                      {userInfo.verifiedEmail}
                    </span>
                    .
                  </>
                )}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleAdminEmailSave}
            className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end"
          >
            <FormInput
              label="New Login Email"
              name="adminEmail"
              type="email"
              value={adminEmailForm.adminEmail}
              onChange={(e) =>
                setAdminEmailForm((prev) => ({ ...prev, adminEmail: e.target.value }))
              }
              placeholder="admin@company.com"
              required
            />
            <div>
              <label
                htmlFor="admin-email-current-pw"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Current Password
                <span className="ml-0.5 text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="admin-email-current-pw"
                  type={showEmailPw ? 'text' : 'password'}
                  value={adminEmailForm.currentPassword}
                  onChange={(e) =>
                    setAdminEmailForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                  }
                  placeholder="Confirm password"
                  required
                  className="block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 pr-10 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
                <button
                  type="button"
                  onClick={() => setShowEmailPw((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                  aria-label={showEmailPw ? 'Hide password' : 'Show password'}
                >
                  {showEmailPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <button
                type="submit"
                disabled={savingAdminEmail}
                className="btn-primary w-full sm:w-auto"
              >
                {savingAdminEmail ? 'Updating...' : 'Update Login Email'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ProfilePage;
