export const departmentRadarColor = '#006ecd';
export type DepartmentRadarEntry = { name: string; count: number };

export function departmentRadarData(rows: DepartmentRadarEntry[]) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const ranked = [...rows].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const axes = Array.from({ length: 6 }, (_, index) => {
    const department = ranked[index];
    return { name: department?.name ?? '-', count: department?.count ?? 0, percent: total && department ? department.count * 100 / total : 0 };
  });
  const maximum = Math.max(5, Math.ceil(axes[0].percent / 5) * 5);
  return { axes, maximum };
}
