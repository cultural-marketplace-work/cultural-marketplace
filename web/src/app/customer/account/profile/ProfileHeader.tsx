'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Camera, CheckCircle2, LoaderCircle } from 'lucide-react';
import { compressImage } from '@/lib/imageCompress';

type UploadMessage = { text: string; error?: boolean } | null;

export default function ProfileHeader({
  name,
  profilePicture,
}: {
  name: string;
  profilePicture: string | null;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<UploadMessage>(null);

  async function onSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const previewUrl = URL.createObjectURL(file);
    setPreview(previewUrl);
    setUploading(true);
    setMsg(null);

    try {
      const compressed = await compressImage(file, 800, 800, 0.85);
      const formData = new FormData();
      formData.append('file', compressed);

      const res = await fetch('/api/customer/profile/photo', { method: 'POST', body: formData });
      const data = (await res.json()) as {
        status?: string;
        message?: string;
        profile_picture?: string;
      };
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message || 'Failed to upload photo.');
      }
      if (!data.profile_picture) {
        throw new Error('Photo uploaded, but the updated profile image could not be loaded.');
      }

      URL.revokeObjectURL(previewUrl);
      setPreview(data.profile_picture);
      setMsg({ text: 'Profile photo updated.' });
      router.refresh();
    } catch (error: unknown) {
      URL.revokeObjectURL(previewUrl);
      setPreview(null);
      setMsg({
        text: error instanceof Error ? error.message : 'Failed to upload photo. Please try again.',
        error: true,
      });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const photo = preview || profilePicture;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-[#E8DCCB] bg-white p-6 shadow-sm font-sans sm:p-8">
      <div
        aria-hidden="true"
        className="absolute -right-10 -top-12 h-48 w-48 rounded-full bg-[#F8EEDC] opacity-70"
      />
      <div
        aria-hidden="true"
        className="absolute -right-2 bottom-0 h-24 w-24 rounded-full border-[14px] border-[#F3E5CD] opacity-50"
      />

      <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
          {/* Avatar */}
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 border-[#D6B56D] bg-[#F5EBDD] shadow-xs sm:h-24 sm:w-24">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt={`${name}'s profile`} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center font-serif text-3xl font-bold text-[#80500D]">
                {name?.charAt(0)?.toUpperCase() || 'C'}
              </div>
            )}
            {uploading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-[#3D3028]/75 text-[11px] font-bold text-white">
                <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />
                <span>Uploading…</span>
              </div>
            )}
          </div>

          {/* Title & Description */}
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[#80500D]">
              Customer Account · Profile
            </p>
            <h1 className="mt-1.5 break-words font-serif text-3xl font-bold text-[#3D3028] sm:text-4xl">
              My Profile
            </h1>
            <p className="mt-1 text-sm font-bold text-[#5A4030]">{name}</p>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[#71675F]">
              Update your profile photo and keep your contact details accurate for orders and workshop bookings.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label="Choose a profile photo"
            onChange={onSelect}
          />
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#8B0000] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#6F0000] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D6B56D]"
            >
              {uploading ? (
                <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <Camera size={15} aria-hidden="true" />
              )}
              <span>{uploading ? 'Uploading…' : 'Change Photo'}</span>
            </button>
            <Link
              href="/customer/account/dashboard"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#D6B56D] bg-white px-4 py-2 text-xs font-bold text-[#8B0000] transition hover:bg-[#FFF5E4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B0000]"
            >
              <span>Back to Logbook</span>
            </Link>
          </div>
          <p className="text-[11px] text-[#8A7D71]">JPEG, PNG, or WebP · up to 8 MB</p>
        </div>
      </div>

      {msg && (
        <div
          role={msg.error ? 'alert' : 'status'}
          className={`relative z-10 mt-4 inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold ${
            msg.error
              ? 'border-crimson-200 bg-crimson-50 text-crimson-800'
              : 'border-ochre-300 bg-ochre-50 text-ochre-900'
          }`}
        >
          {msg.error ? (
            <AlertCircle size={15} aria-hidden="true" />
          ) : (
            <CheckCircle2 size={15} aria-hidden="true" />
          )}
          <span>{msg.text}</span>
        </div>
      )}
    </section>
  );
}
