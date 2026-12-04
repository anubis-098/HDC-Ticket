import { categoryLabels } from '@/lib/category-label';
import { jsPDF } from 'jspdf';
import '@fontsource/sarabun/latin-400.css';
import '@fontsource/sarabun/latin-700.css';
import { heatmapLevel, heatmapRanges } from './ticket-heatmap-scale';
import { departmentRadarColor, departmentRadarData, type DepartmentRadarEntry } from './department-radar-data';

type BreakdownRow = { name: string; count: number };
type Metrics = {
  total: number;
  completed: number;
  met: number;
  missed: number;
  open: number;
  openOverdue: number;
  excluded: number;
  medianMinutes: number | null;
};

export type SlaSummary = {
  from: string;
  to: string;
  targetMinutes: number;
  days: { date: string; count: number }[];
  departments: DepartmentRadarEntry[];
  categories: (BreakdownRow & { key: string | null })[];
  issues: { path: { name: string; key: string | null }[]; count: number }[];
  sites: (Metrics & { site: string })[];
  staff: (Metrics & { username: string | null; fullName: string | null })[] | null;
};

const formatNumber = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format;
const reportDate = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Bangkok',
});
const width = 794;
const height = 1123;
const navy = '#163457';
const muted = '#49647d';
const scale = 2;
const cjBlue = '#006ecd';
const cjRed = '#ef151e';
const cjOrange = '#ff9700';
const contentWidth = 690;
const rowsPerPage = 4;
const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const heatmapColors = ['#eaf0f7', '#c4e1fb', '#82bbf2', '#2378bf', '#0b4d88'];


const englishLabel = (name: string, fallback: string) => /^[\x20-\x7e]+$/.test(name) ? name : fallback;
const categoryLabel = (name: string, key: string | null) =>
  englishLabel(name, key ? categoryLabels[key] ?? key.replace(/[-_]+/g, ' ') : 'Uncategorized');
const percentage = (count: number, total: number) => total ? `${formatNumber(count * 100 / total)}%` : '-';

function topBreakdown(rows: BreakdownRow[], other: string) {
  const totals = new Map<string, number>();
  for (const { name, count } of rows) totals.set(name, (totals.get(name) ?? 0) + count);
  const ranked = [...totals.entries()].map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'en'));
  if (ranked.length <= 5) return ranked;
  const leading = ranked.filter(({ name }) => name !== other).slice(0, 4);
  const otherCount = ranked.reduce((sum, row) => leading.includes(row) ? sum : sum + row.count, 0);
  return [
    ...leading,
    { name: other, count: otherCount },
  ];
}

export async function createSlaPdf(report: SlaSummary) {
  const logo = new Image();
  logo.src = '/brand/cj-logistics.svg';
  const [hasLogo] = await Promise.all([
    logo.decode().then(() => true, () => false),
    ...[400, 700].map((weight) => document.fonts.load(`${weight} 20px Sarabun`, 'CJ IT Ticket Summary CDC HDC')),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const drawing = canvas.getContext('2d');
  if (!drawing) throw new Error('เบราว์เซอร์ไม่รองรับการสร้างรายงาน PDF');
  const context = drawing;
  context.scale(scale, scale);
  context.textBaseline = 'alphabetic';

  function box(x: number, y: number, w: number, h: number, color: string, radius = 0) {
    context.beginPath();
    context.roundRect(x, y, w, h, radius);
    context.fillStyle = color;
    context.fill();
  }
  function text(value: string, x: number, y: number, size: number, color = navy, weight = 400, max?: number) {
    context.fillStyle = color;
    context.font = `${weight} ${size}px Sarabun, Tahoma, sans-serif`;
    if (max === undefined) context.fillText(value, x, y);
    else context.fillText(value, x, y, max);
  }

  function line(x: number, y: number, endX: number, endY: number, color: string, weight = 1) {
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(endX, endY);
    context.strokeStyle = color;
    context.lineWidth = weight;
    context.stroke();
  }

  const totals = report.sites.reduce((sum, row) => ({
    total: sum.total + row.total,
    completed: sum.completed + row.completed,
    met: sum.met + row.met,
    missed: sum.missed + row.missed,
    open: sum.open + row.open,
    overdue: sum.overdue + row.openOverdue,
    excluded: sum.excluded + row.excluded,
  }), { total: 0, completed: 0, met: 0, missed: 0, open: 0, overdue: 0, excluded: 0 });
  const radar = departmentRadarData(report.departments);
  const categories = topBreakdown(report.categories.map(({ name, key, count }) => ({
    name: categoryLabel(name, key), count,
  })), 'Other categories');

  function drawDepartmentRadar() {
    box(52, 510, 335, 237, '#f5f9fe', 9);
    text('Tickets by department', 66, 535, 16, navy, 700);
    text('Share of all tickets (%)', 66, 550, 9, muted);
    const centre = { x: 219, y: 600 };
    const radius = 32;
    const angle = (index: number) => index * 2 * Math.PI / radar.axes.length - Math.PI / 2;
    const point = (index: number, distance: number) => ({
      x: centre.x + Math.cos(angle(index)) * distance,
      y: centre.y + Math.sin(angle(index)) * distance,
    });
    function polygon(distances: number[], color: string, weight: number, fill?: string) {
      context.beginPath();
      distances.forEach((distance, index) => {
        const { x, y } = point(index, distance);
        if (index) context.lineTo(x, y);
        else context.moveTo(x, y);
      });
      context.closePath();
      if (fill) {
        context.fillStyle = fill;
        context.fill();
      }
      context.strokeStyle = color;
      context.lineWidth = weight;
      context.stroke();
    }
    for (const proportion of [.25, .5, .75, 1]) {
      polygon(radar.axes.map(() => radius * proportion), '#d8e6f1', 1);
    }
    radar.axes.forEach(({ name }, index) => {
      const edge = point(index, radius);
      line(centre.x, centre.y, edge.x, edge.y, '#d8e6f1');
      const label = point(index, radius + 9);
      const direction = Math.cos(angle(index));
      context.textAlign = direction > .3 ? 'left' : direction < -.3 ? 'right' : 'center';
      text(englishLabel(name, 'Department ' + (index + 1)), label.x, label.y + 3, 9, muted, 700, 89);
    });
    context.textAlign = 'left';
    const distances = radar.axes.map(({ percent }) => radius * percent / radar.maximum);
    polygon(distances, departmentRadarColor, 2, departmentRadarColor + '26');
    distances.forEach((distance, index) => {
      if (!distance) return;
      const { x, y } = point(index, distance);
      box(x - 2, y - 2, 4, 4, departmentRadarColor, 2);
    });
    text('Department', 66, 654, 9, muted, 700);
    context.textAlign = 'right';
    text('Tickets', 306, 654, 9, muted, 700);
    text('Share', 369, 654, 9, muted, 700);
    context.textAlign = 'left';
    radar.axes.forEach(({ name, count, percent }, index) => {
      const y = 668 + 14 * index;
      box(64, y - 9, 311, 13, index % 2 ? '#f5f9fe' : '#eaf2fa', 3);
      text(englishLabel(name, 'Department ' + (index + 1)), 66, y, 9, navy, 400, 190);
      context.textAlign = 'right';
      text(count ? formatNumber(count) : '-', 306, y, 9, muted);
      text(count ? formatNumber(percent) + '%' : '-', 369, y, 9, muted, 700);
      context.textAlign = 'left';
    });
  }

  function drawCategoryBars() {
    box(407, 510, 335, 237, '#f5f9fe', 9);
    text('Issues by category', 421, 535, 16, navy, 700);
    if (!categories.length) {
      text('No tickets in this period.', 421, 561, 12, muted);
      return;
    }
    const left = 559, right = 703, top = 552, bottom = 708;
    const step = Math.max(1, Math.ceil(Math.max(...categories.map(({ count }) => count)) / 3));
    for (let tick = 0; tick <= 3; tick++) {
      const x = left + tick * (right - left) / 3;
      line(x, top, x, bottom, '#dbe8f5');
      context.textAlign = 'center';
      text(formatNumber(tick * step), x, 724, 9, muted);
    }
    context.textAlign = 'left';
    const spacing = (bottom - top) / categories.length;
    categories.forEach(({ name, count }, index) => {
      const y = top + spacing * (index + .5);
      const barWidth = count * (right - left) / (step * 3);
      text(name, 421, y + 3, 11, navy, 400, 129);
      if (barWidth) box(left, y - 6, barWidth, 12, '#0788c5', 3);
      text(formatNumber(count), left + barWidth + 6, y + 3, 10, muted, 700, 28);
    });
  }

  function drawDailyHeatmap() {
    text('Daily ticket heatmap', 52, 777, 17, navy, 700);
    text('Opened tickets by day · Bangkok time', 52, 795, 11, muted);
    const months = new Map<string, SlaSummary['days']>();
    for (const day of report.days) {
      const month = day.date.slice(0, 7);
      const existing = months.get(month);
      if (existing) existing.push(day);
      else months.set(month, [day]);
    }
    const panelWidth = contentWidth / Math.max(months.size, 1);
    let panel = 0;
    for (const [month, days] of months) {
      const first = new Date(`${month}-01T00:00:00Z`);
      const weekdayOffset = (first.getUTCDay() + 6) % 7;
      const tile = 17, gap = 4;
      const left = 52 + panel * panelWidth + (panelWidth - (tile * 7 + gap * 6)) / 2;
      text(monthLabel.format(first), left, 816, 12, navy, 700);
      context.textAlign = 'center';
      weekdays.forEach((weekday, column) => text(weekday, left + column * (tile + gap) + tile / 2, 831, 8, muted));
      for (const { date, count } of days) {
        const dayNumber = Number(date.slice(-2));
        const cell = weekdayOffset + dayNumber - 1;
        const x = left + (cell % 7) * (tile + gap);
        const y = 837 + Math.floor(cell / 7) * (tile + gap);
        const level = heatmapLevel(count);
        box(x, y, tile, tile, heatmapColors[level], 3);
        text(String(dayNumber), x + tile / 2, y + 12, 9, level >= 3 ? '#ffffff' : navy, 700);
      }
      context.textAlign = 'left';
      panel++;
    }
    heatmapRanges.forEach((range, index) => {
      const x = 52 + index * 55;
      box(x, 966, 10, 10, heatmapColors[index], 2);
      text(range.replace('–', '-'), x + 14, 975, 9, muted);
    });
  }

  const issueRows = report.issues.map(({ path, count }) => ({
    categoryPath: path.map(({ name, key }) => categoryLabel(name, key)).join(' / ') || 'Uncategorized',
    count,
  })).sort((a, b) => a.categoryPath.localeCompare(b.categoryPath, 'en'));
  const tables = [
    {
      title: 'Issue breakdown',
      description: 'Each row follows the category hierarchy from the main category to the selected issue.',
      headers: ['Category path', 'Tickets', 'Share'],
      columns: [66, 598, 670],
      rows: issueRows.map(({ categoryPath, count }) => [categoryPath, formatNumber(count), percentage(count, totals.total)]),
      note: 'Each ticket is counted once at its selected category. Share uses all tickets opened in the reporting period.',
    },
    ...(report.staff === null ? [] : [{
      title: 'IT staff performance',
      description: 'Workload and SLA by current assignee, ordered by resolved tickets.',
      headers: ['Assignee', 'Assigned', 'Resolved', 'Within SLA', 'SLA rate', 'Open', 'Overdue', 'Median (min)'],
      columns: [66, 263, 331, 398, 476, 547, 598, 654],
      rows: report.staff.map((row) => [
        row.username ? englishLabel(row.fullName ?? '', row.username) : 'Unassigned',
        formatNumber(row.total), formatNumber(row.completed), formatNumber(row.met), percentage(row.met, row.completed),
        formatNumber(row.open), formatNumber(row.openOverdue), row.medianMinutes === null ? '-' : formatNumber(row.medianMinutes),
      ]),
      note: 'SLA rate and median use resolved tickets. Open excludes rejected and closed tickets without Success.',
    }]),
  ];
  const detailRowsPerPage = 27;
  const detailPages = tables.flatMap((table) =>
    Array.from({ length: Math.max(1, Math.ceil(table.rows.length / detailRowsPerPage)) }, (_, index) => ({
      ...table,
      rows: table.rows.slice(index * detailRowsPerPage, (index + 1) * detailRowsPerPage),
    })),
  );
  const overviewPages = Math.max(1, Math.ceil(report.sites.length / rowsPerPage));
  const pages = overviewPages + detailPages.length;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: 'CJ IT Ticket Summary', subject: 'Ticket demand, SLA and IT staff performance' });

  for (let page = 0; page < pages; page++) {
    if (page) doc.addPage();
    box(0, 0, width, height, '#ffffff');
    box(0, 0, width, 143, '#f2f8ff');
    box(0, 0, width - 84, 7, cjBlue);
    box(width - 84, 0, 42, 7, cjRed);
    box(width - 42, 0, 42, 7, cjOrange);
    if (hasLogo) {
      const logoHeight = 24;
      context.drawImage(logo, 52, 21, logoHeight * logo.naturalWidth / logo.naturalHeight, logoHeight);
    } else {
      text('CJ LOGISTICS', 52, 41, 15, cjBlue, 700);
    }
    context.textAlign = 'right';
    text(page < overviewPages ? '01  /  OVERVIEW' : detailPages[page - overviewPages].title.toUpperCase(), 742, 41, 11, cjBlue, 700);
    context.textAlign = 'left';
    text('CJ IT Ticket Summary', 52, 86, 31, navy, 700);
    text(`${reportDate.format(new Date(report.from))} - ${reportDate.format(new Date(report.to))} · Bangkok time`, 52, 118, 13, muted, 400, 686);

    const detail = detailPages[page - overviewPages];
    if (detail) {
      text(detail.title, 52, 181, 23, navy, 700);
      text(detail.description, 52, 205, 12, muted);
      box(52, 223, contentWidth, 29, cjBlue, 5);
      detail.headers.forEach((header, index) => text(header, detail.columns[index], 242, 10, '#ffffff', 700));
      detail.rows.forEach((row, index) => {
        const y = 256 + index * 26;
        box(52, y, contentWidth, 23, index % 2 ? '#edf4fb' : '#f6f9fc', 4);
        row.forEach((value, column) =>
          text(value, detail.columns[column], y + 15, 11, navy, column === 0 ? 700 : 400,
            (detail.columns[column + 1] ?? 742) - detail.columns[column] - 10),
        );
      });
      if (!detail.rows.length) text('No tickets opened in this period.', 66, 278, 12, muted);
      box(52, 969, contentWidth, 55, '#edf4fb', 8);
      text('How to read this table', 66, 990, 12, navy, 700);
      text(detail.note, 66, 1009, 11, muted, 400, 662);
    } else {
      const cards = [
        { label: 'Tickets opened', value: formatNumber(totals.total), fill: '#eef5ff', color: '#174c81' },
        { label: 'Resolved', value: formatNumber(totals.completed), fill: '#eaf7f3', color: '#126653' },
        { label: 'Resolved within SLA', value: percentage(totals.met, totals.completed), fill: '#fff5e0', color: '#805315' },
        { label: 'Open overdue', value: formatNumber(totals.overdue), fill: '#fdf0f1', color: '#9e2235' },
      ];
      cards.forEach(({ label, value, fill, color }, index) => {
        const x = 52 + index * 175;
        box(x, 164, 165, 73, fill, 10);
        text(label, x + 14, 188, 12, color, 700);
        text(value, x + 14, 219, 24, color, 700, 137);
      });
      text(`SLA target: ${formatNumber(report.targetMinutes)} min · Resolved late: ${formatNumber(totals.missed)} · Open: ${formatNumber(totals.open)}`, 52, 265, 13, muted, 700, 686);

      text('SLA by site', 52, 319, 18, navy, 700);
      const columns = [68, 218, 304, 388, 466, 548, 649];
      box(52, 333, contentWidth, 26, cjBlue, 5);
      ['Site', 'Opened', 'Resolved', 'Within SLA', 'Late', 'Overdue', 'Median (min)'].forEach((name, index) =>
        text(name, columns[index], 350, 11, '#ffffff', 700),
      );
      const rows = report.sites.slice(page * rowsPerPage, (page + 1) * rowsPerPage);
      rows.forEach((row, index) => {
        const y = 364 + index * 29;
        box(52, y, contentWidth, 25, index % 2 ? '#eef4fa' : '#f6f9fc', 4);
        const values = [englishLabel(row.site, 'Other site'), row.total, row.completed, row.met, row.missed, row.openOverdue, row.medianMinutes];
        values.forEach((value, column) =>
          text(typeof value === 'number' ? formatNumber(value) : (value ?? '-'), columns[column], y + 17, 12,
            column === 5 ? '#9e2235' : navy, column === 0 ? 700 : 400, column === 0 ? 140 : 78),
        );
      });
      if (!rows.length) text('No tickets opened in this period.', 68, 387, 12, muted);
      if (page === 0) {
        drawDepartmentRadar();
        drawCategoryBars();
        drawDailyHeatmap();
      }

      box(52, 987, contentWidth, 65, '#edf4fb', 8);
      text('SLA method', 65, 1007, 12, navy, 700);
      text('Creation to first Success, including approval and Pending. Rate and median use resolved tickets.', 65, 1025, 11, muted, 400, 660);
      text(`Excluded from SLA: ${formatNumber(totals.excluded)} rejected or closed without Success.`, 65, 1042, 11, muted, 400, 660);
    }
    text('CJ LOGISTICS  /  IT HELPDESK', 52, 1082, 10, muted, 700);
    text(`${page + 1} / ${pages}`, 691, 1082, 10, muted);
    doc.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  }
  return doc;
}
