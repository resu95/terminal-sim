// Files that several lessons share.

export const SHOP_LOG = [
  '2026-12-14 22:01:12 INFO  login user=anna',
  '2026-12-14 22:03:40 INFO  order created id=1040',
  '2026-12-14 22:04:02 WARN  slow response 2100ms',
  '2026-12-14 22:07:55 INFO  login user=luca',
  '2026-12-14 22:09:13 ERROR payment failed id=1041',
  '2026-12-14 22:09:14 INFO  retry payment id=1041',
  '2026-12-14 22:11:30 INFO  order created id=1042',
  '2026-12-14 22:15:01 INFO  login user=Anna',
  '2026-12-14 22:19:47 WARN  slow response 3400ms',
  '2026-12-14 22:20:03 ERROR database timeout',
  '2026-12-14 22:20:04 ERROR payment failed id=1043',
  '2026-12-14 22:21:18 INFO  login user=noah',
  '2026-12-14 22:25:36 INFO  order created id=1044',
  '2026-12-14 22:31:09 WARN  disk usage 91%',
  '2026-12-14 22:40:22 ERROR database timeout',
  '2026-12-14 22:40:25 INFO  restart service=db',
  '2026-12-14 22:41:00 INFO  service up service=db',
  '2026-12-14 22:44:13 INFO  login user=mia',
  '2026-12-14 22:52:30 INFO  order created id=1045',
  '2026-12-14 23:02:08 ERROR mail not sent id=1045',
  '2026-12-14 23:10:45 INFO  logout user=anna',
  '2026-12-14 23:12:19 WARN  slow response 2800ms',
  '2026-12-14 23:30:00 INFO  backup started',
  '2026-12-14 23:34:51 INFO  backup finished',
];

export const ERROR_LINES = SHOP_LOG.filter((l) => l.includes('ERROR'));

export const VISITORS = ['anna', 'luca', 'anna', 'noah', 'mia', 'anna', 'luca', 'elif', 'anna', 'noah', 'luca', 'anna', 'mia', 'noah', 'luca', 'anna'];

export const VISITORS_UNIQUE = [...new Set(VISITORS)].sort();

// "      6 anna" and so on, the three most frequent first
export const VISITORS_TOP3 = (() => {
  const count = {};
  for (const v of VISITORS) count[v] = (count[v] || 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, n]) => `${n} ${name}`);
})();

export function shopFolder(b, t) {
  b.dir('~/shop');
  b.file('~/shop/shop.log', SHOP_LOG.join('\n') + '\n', { daysAgo: 0 });
  b.file('~/shop/visitors.txt', VISITORS.join('\n') + '\n', { daysAgo: 0 });
  b.file('~/shop/notes/ideas.txt', t(
    'Ideen für den Shop\n- Rabatt für Stammkunden\n- Newsletter einmal im Monat\n',
    'Ideas for the shop\n- discount for regular customers\n- newsletter once a month\n',
  ));
  b.file('~/shop/notes/meeting.txt', t(
    'Sitzung vom Montag\nThema: Lieferzeiten\nNächster Termin in zwei Wochen\n',
    'Monday meeting\nTopic: delivery times\nNext meeting in two weeks\n',
  ));
  b.file('~/shop/products/prices-2026.txt', t(
    'Kaffee 250 g   9.80\nTee 100 g      6.50\nRabatt ab 5 Stück: 10 %\n',
    'Coffee 250 g   9.80\nTea 100 g      6.50\ndiscount from 5 pieces: 10 %\n',
  ));
  b.file('~/shop/products/readme.md', t('Preislisten nach Jahr.\n', 'Price lists by year.\n'));
  b.file('~/shop/archive/2025/prices-2025.txt', t(
    'Kaffee 250 g   9.20\nTee 100 g      6.20\n',
    'Coffee 250 g   9.20\nTea 100 g      6.20\n',
  ), { daysAgo: 300 });
}
