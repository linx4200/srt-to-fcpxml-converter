import { ChevronDown } from 'lucide-react';
import { FRAME_RATES } from '../../domain/subtitleStyle/frameRate';
import { useI18n } from '../../i18n';
import { useAppStore } from '../../store/useAppStore';

export function FpsSettings() {
  const { t } = useI18n();
  const fps = useAppStore((state) => state.subtitleStyle.fps);
  const updateSubtitleStyle = useAppStore((state) => state.updateSubtitleStyle);

  return (
    <section className="space-y-2">
      <label htmlFor="project-fps" className="text-xs font-bold text-white/40 uppercase tracking-widest block">
        {t('frameRate')}
      </label>
      <div className="relative text-white/60">
        <select
          id="project-fps"
          aria-describedby="fps-hint"
          required
          value={fps ?? ''}
          onChange={(event) => {
            const rate = FRAME_RATES.find(rate => String(rate.fps) === event.target.value);
            if (rate) updateSubtitleStyle({ fps: rate.fps });
          }}
          className="w-full appearance-none p-3 pr-10 rounded-lg border border-transparent bg-white/5
            text-sm text-inherit cursor-pointer hover:bg-white/10 focus:border-theme-primary focus:outline-none open:border-theme-primary"
        >
          <option value="" disabled>{t('chooseFrameRate')}</option>
          {FRAME_RATES.map(({ fps }) => <option key={fps} value={fps}>{fps} fps</option>)}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2"
        />
      </div>
      <p id="fps-hint" className="settings-hint">{t('frameRateHint')}</p>
    </section>
  );
}
