export const eisDemo = {
    year: 2026,
    paymentMonthsThrough: 3,
    receivedAt: '2026-03-31T09:00:00+08:00',
    issued: [1, 2, 3].map((month) => ({ type: 'TRAFIK', department: 'Jabatan Contoh', month, year: 2026, count: 100 + month * 20 })),
    paid: [1, 2, 3].map((month) => ({ type: 'TRAFIK', department: 'Jabatan Contoh', month, year: 2026, count: 40 + month * 10, amount: `${1000 + month * 250}.00` })),
};
