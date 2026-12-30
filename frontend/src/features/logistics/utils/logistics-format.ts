// frontend/src/features/logistics/utils/logistics-format.ts

import type {
  DispatchStatus,
  ListStatusFilter,
} from '../types/logistics.types';

export const DISPATCH_STATUS_META: Record<
  DispatchStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  TO_SCHEDULE: {
    label: 'Por programar',
    badgeClass:
      'border-gray-200 bg-gray-100 text-gray-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    dotClass: 'bg-slate-500',
  },
  SCHEDULED: {
    label: 'Programado',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
    dotClass: 'bg-blue-600',
  },
  TO_PICK: {
    label: 'Por recoger',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
    dotClass: 'bg-amber-400',
  },
  HANDED_OVER: {
    label: 'Entregado al transportista',
    badgeClass:
      'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300',
    dotClass: 'bg-teal-500',
  },
  IN_ROUTE: {
    label: 'En ruta',
    badgeClass: 'border-blue-600 bg-blue-600 text-white',
    dotClass: 'bg-blue-600',
  },
  DELIVERED: {
    label: 'Entregado',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
  },
  INCIDENT: {
    label: 'Incidencia',
    badgeClass:
      'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300',
    dotClass: 'bg-red-600',
  },
};

export const LIST_STATUS_TABS: Array<{
  value: ListStatusFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'TO_SCHEDULE', label: 'Por programar' },
  { value: 'SCHEDULED', label: 'Programados' },
  { value: 'TO_PICK', label: 'Por recoger' },
  { value: 'IN_ROUTE', label: 'En ruta' },
  { value: 'DELIVERED', label: 'Entregados' },
  { value: 'INCIDENT', label: 'Incidencias' },
];

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export function formatLongDate(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return date;
  }
  return `${parsed.getDate()} de ${MONTHS[parsed.getMonth()]} de ${parsed.getFullYear()}`;
}

export function formatShortDate(date: string): string {  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return date;
  }
  const shortMonths = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  return `${String(parsed.getDate()).padStart(2, '0')} ${
    shortMonths[parsed.getMonth()]
  } ${parsed.getFullYear()}`;
}

const WEEKDAYS = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

export function formatDateWithWeekday(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return date;
  }
  const weekday = WEEKDAYS[parsed.getDay()] ?? '';
  const capitalized =
    weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${capitalized}, ${formatLongDate(date)}`;
}

export function startTimeOf(timeWindow: string | null): string {
  if (!timeWindow) {
    return '09:00';
  }
  const [start] = timeWindow.split('-');
  return start?.trim() || '09:00';
}

export function addMinutesToTime(time: string, minutes: number): string {
  const [hours, mins] = time.split(':').map((value) => Number(value));
  if (!Number.isFinite(hours) || !Number.isFinite(mins)) {
    return time;
  }
  const total = (hours * 60 + mins + minutes + 24 * 60) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(
    total % 60
  ).padStart(2, '0')}`;
}

export function formatNumericDate(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}
