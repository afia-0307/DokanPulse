import { useEffect, useState } from 'react';

function getPositionClass(position) {
  switch (position) {
    case 'top-left':
      return 'top-4 left-4';
    case 'top-right':
      return 'top-4 right-4';
    case 'bottom-left':
      return 'bottom-4 left-4';
    case 'bottom-right':
    default:
      return 'bottom-4 right-4';
  }
}

function formatDateAndYear(date) {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function formatLocalIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getMsUntilNextDay(date) {
  const nextDay = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + 1,
    0,
    0,
    1
  );
  return Math.max(1000, nextDay.getTime() - date.getTime());
}

export default function CornerDateYear({
  position = 'bottom-right',
  className = '',
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timerId;

    const scheduleNextUpdate = () => {
      timerId = window.setTimeout(() => {
        const current = new Date();
        setNow(current);
        scheduleNextUpdate();
      }, getMsUntilNextDay(new Date()));
    };

    scheduleNextUpdate();

    return () => {
      window.clearTimeout(timerId);
    };
  }, []);

  const positionClass = getPositionClass(position);

  return (
    <div
      className={`fixed z-50 select-none rounded-lg border border-slate-200/80 bg-white/90 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur-sm ${positionClass} ${className}`.trim()}
      aria-label="Current date and year"
    >
      <time dateTime={formatLocalIsoDate(now)}>
        {formatDateAndYear(now)}
      </time>
    </div>
  );
}
