import React, { useRef } from 'react';
import { CircleHelp, Upload, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useAppStore } from '../../store/useAppStore';

interface FileUploadProps {
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClearAll?: () => void;
}

/* 上传区固定高度，避免空态和已上传态切换时设置栏抖动。 */
const COMPACT_UPLOAD_AREA_HEIGHT_CLASS = 'h-16';

export function FileUpload({ onFileSelect, onClearAll }: FileUploadProps) {
  const { t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const removePunctuation = useAppStore((state) => state.removeSubtitlePunctuation);
  const setRemovePunctuation = useAppStore((state) => state.setRemoveSubtitlePunctuation);
  const needsFrameRate = useAppStore((state) => state.subtitleStyle.fps === null);
  const subtitleFileName = useAppStore((state) => state.subtitleFileName);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFileSelect(e);
    e.currentTarget.value = '';
  };

  const handleDelete = () => {
    if (window.confirm(t('clearAllConfirm'))) {
      onClearAll?.();
    }
  };

  return (
    <section className="space-y-2">
      <label className="text-xs font-bold text-white/40 uppercase tracking-widest block">
        {t('subtitleFile')}
      </label>
      {subtitleFileName ? (
        <div className={`bg-white/5 border border-white/10 rounded-2xl p-3 flex items-center justify-between group ${COMPACT_UPLOAD_AREA_HEIGHT_CLASS}`}>
          <div className="flex min-w-0 items-center gap-3 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-theme-primary/20 flex items-center justify-center shrink-0">
              <Upload size={16} className="text-theme-primary" />
            </div>
            <div className="overflow-hidden">
              <p className="text-sm font-medium truncate">{subtitleFileName}</p>
              <p className="text-[10px] text-white/30 uppercase tracking-tighter">{t('srtLoaded')}</p>
            </div>
          </div>
          <button
            onClick={handleDelete}
            className="p-2 hover:bg-white/10 hover:cursor-pointer rounded-full transition-colors opacity-0 group-hover:opacity-100"
          >
            <X size={16} className="text-white/40" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={needsFrameRate}
          onClick={() => fileInputRef.current?.click()}
          className={`w-full disabled:opacity-60 disabled:cursor-not-allowed border-2 border-dashed border-white/10 rounded-2xl p-3 flex items-center gap-3 hover:border-theme-primary/50 hover:bg-theme-primary/5 cursor-pointer transition-all group ${COMPACT_UPLOAD_AREA_HEIGHT_CLASS}`}
        >
          <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center shrink-0 group-hover:bg-theme-primary/20 transition-all">
            <Upload size={16} className="text-white/40 group-hover:text-theme-primary" />
          </div>
          <div className="min-w-0 text-left">
            <p className="text-sm font-medium">{needsFrameRate ? t('selectBeforeImport') : t('uploadSrt')}</p>
          </div>
        </button>
      )}
      <input
        disabled={needsFrameRate}
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        accept=".srt"
        className="hidden"
      />
      <div className="relative flex items-center gap-2 text-xs text-white/60">
        <label className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" checked={removePunctuation}
            onChange={(event) => setRemovePunctuation(event.target.checked)}
            className="accent-theme-primary" />
          {t('removeSubtitlePunctuation')}
        </label>
        <span className="group/help inline-flex shrink-0">
          <button
            type="button"
            aria-label={t('punctuationProcessingHint')}
            aria-describedby="punctuation-processing-hint"
            className="cursor-help text-white/40 hover:text-theme-primary focus-visible:text-theme-primary"
          >
            <CircleHelp size={14} />
          </button>
          <span
            id="punctuation-processing-hint"
            role="tooltip"
            className="pointer-events-none absolute left-0 right-0 top-full z-20 mt-2 hidden rounded-lg border border-white/10 bg-theme-surface p-3 text-xs leading-relaxed text-white/80 shadow-lg group-hover/help:block group-focus-within/help:block"
          >
            {t('punctuationProcessingHint')}
          </span>
        </span>
      </div>
    </section>
  );
}
