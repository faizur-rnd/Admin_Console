import React from 'react';
import {
  DEFAULT_LETTERHEAD_CONFIG,
  type CertificateStatus,
  type LetterheadConfig,
} from '../../lib/lettersEngine';
import { Card } from '../ui';

interface LetterheadPreviewProps {
  organizationName: string;
  referenceNo: string;
  category: string;
  status: CertificateStatus;
  letterDate: string;
  renderedBody: string;
  verificationCode: string;
  signatoryName: string;
  signatoryDesignation: string;
  signatureDataUrl?: string;
  signatureMode?: 'none' | 'typed' | 'drawn';
  letterhead?: Partial<LetterheadConfig>;
  compact?: boolean;
}

export const LetterheadPreview: React.FC<LetterheadPreviewProps> = ({
  organizationName,
  referenceNo,
  category,
  status,
  letterDate,
  renderedBody,
  verificationCode,
  signatoryName,
  signatoryDesignation,
  signatureDataUrl,
  signatureMode,
  letterhead,
  compact = false,
}) => {
  const accent =
    letterhead?.accentColor && /^#[0-9a-fA-F]{6}$/.test(letterhead.accentColor)
      ? letterhead.accentColor
      : DEFAULT_LETTERHEAD_CONFIG.accentColor;
  const isSerif = letterhead?.fontStyle === 'serif';
  const tagline = letterhead?.tagline?.trim() || `${category} · Official Letterhead`;
  const footerAddress = letterhead?.footerAddress?.trim() || DEFAULT_LETTERHEAD_CONFIG.footerAddress;
  const showSeal = (letterhead?.showSeal ?? true) && (status === 'Issued' || status === 'Approved');
  const sigMode = signatureMode ?? letterhead?.signatureMode ?? 'typed';
  const watermarkText =
    status === 'Issued'
      ? ''
      : status === 'Approved'
      ? 'APPROVED'
      : status === 'Pending Approval'
      ? 'PENDING APPROVAL'
      : status.toUpperCase();

  return (
    <Card
      className={`bg-white text-[#172C35] border-[#DCE6E2] relative overflow-hidden shadow-[var(--shadow-card)] border-t-[6px] ${
        compact ? 'p-5' : 'p-8 lg:p-10'
      }`}
    >
      <div
        aria-hidden="true"
        className="h-[6px] w-full absolute top-0 left-0 right-0"
        style={{ backgroundColor: accent }}
      />
      {watermarkText && (
        <div
          aria-hidden="true"
          className={`pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.045] -rotate-24 font-bold tracking-[0.18em] text-[#172C35] ${
            compact ? 'text-[34px]' : 'text-[54px]'
          }`}
        >
          {watermarkText}
        </div>
      )}

      <div className={`relative z-10 flex flex-col ${compact ? 'gap-4' : 'gap-6'} ${isSerif ? 'font-serif' : 'font-sans'}`}>
        <div
          className="flex flex-wrap items-start justify-between gap-3 border-b-2 pb-3.5"
          style={{ borderColor: accent }}
        >
          <div>
            <div className={`${compact ? 'text-[15px]' : 'text-[20px]'} font-bold tracking-tight text-[#172C35]`}>
              {organizationName}
            </div>
            <div className="text-[11.5px] text-[#5F706D] mt-0.5">{tagline}</div>
          </div>
          <div className="text-right font-mono text-[11px] text-[#5F706D] leading-relaxed">
            <div>Ref: {referenceNo}</div>
            <div>Date: {letterDate}</div>
            <div>Status: {status}</div>
          </div>
        </div>

        <pre
          className={`whitespace-pre-wrap text-[#172C35] ${
            compact ? 'text-[12px] leading-[1.6] min-h-[160px]' : 'text-[14px] leading-[1.75] min-h-[300px]'
          } ${isSerif ? 'font-serif' : 'font-sans'}`}
        >
          {renderedBody}
        </pre>

        {sigMode !== 'none' && (
          <div className="flex flex-wrap items-end justify-between gap-4 pt-2">
            <div>
              {sigMode === 'drawn' && signatureDataUrl ? (
                <img
                  src={signatureDataUrl}
                  alt="Authorized signature"
                  className="max-h-[48px] max-w-[200px] object-contain mb-1"
                />
              ) : (
                <div className="font-serif italic text-[22px] text-[#172C35] leading-none mb-1.5">
                  {signatoryName}
                </div>
              )}
              <div className="border-t border-[#9ab0aa] w-[200px] pt-1.5">
                <div className="text-[12.5px] font-semibold text-[#172C35]">{signatoryName}</div>
                <div className="text-[11px] text-[#5F706D]">{signatoryDesignation}</div>
              </div>
            </div>

            {showSeal && (
              <div
                className="w-[82px] h-[82px] rounded-full border-2 flex items-center justify-center -rotate-10 opacity-85 shrink-0"
                style={{ borderColor: accent, color: accent }}
              >
                <div
                  className="w-[68px] h-[68px] rounded-full border border-dashed flex flex-col items-center justify-center text-center px-1"
                  style={{ borderColor: accent }}
                >
                  <span className="text-[8.5px] font-bold tracking-[0.12em]">
                    {status === 'Issued' ? 'VERIFIED' : 'APPROVED'}
                  </span>
                  <span className="text-[6.5px] font-semibold leading-tight mt-0.5 truncate max-w-[54px]">
                    {organizationName.toUpperCase()}
                  </span>
                  <span className="text-[7.5px] font-mono mt-0.5">{verificationCode.slice(-6)}</span>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="pt-3.5 border-t border-[#DCE6E2] flex flex-col gap-1 text-[#5F706D]">
          <div className="flex flex-wrap justify-between gap-2 font-mono text-[10.5px]">
            <span>Verification: {verificationCode}</span>
            <span>
              {signatoryName} · {signatoryDesignation}
            </span>
          </div>
          <div className="text-[10.5px] text-[#7a8d89]">{footerAddress}</div>
        </div>
      </div>
    </Card>
  );
};
