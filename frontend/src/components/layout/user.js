// "Alex Rivera (Supply Chain Lead)" -> { name: 'Alex Rivera', title: 'Supply Chain Lead' }
export function splitUser(user) {
  const full = user?.full_name || 'Analyst';
  const m = full.match(/^(.*?)\s*\((.+)\)\s*$/);
  const name = m ? m[1] : full;
  const title = m ? m[2] : user?.role ? user.role[0].toUpperCase() + user.role.slice(1) : '';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
  return { name, title, initials: initials || 'U' };
}
