<?php

return [
    'enabled' => env('SKB_ENABLED', true),
    'datasets' => [
        'summary' => ['id' => '1da35028-84b1-11ef-868f-b883034ed764', 'dates' => true, 'notice' => null],
        'receipts' => ['id' => 'be0d6bee-7c14-11ef-b169-566f741f0006', 'dates' => true, 'notice' => null],
        'tax' => ['id' => 'e50e8b28-807a-11ef-868f-b883034ed764', 'dates' => true, 'notice' => null],
        'non-tax' => ['id' => 'a68e9ada-823b-11ef-868f-b883034ed764', 'dates' => true, 'notice' => null],
        'compound' => ['id' => '97700edc-a742-11ef-bd39-0050569b1560', 'dates' => true, 'notice' => 'Kutipan SKB boleh berbeza daripada rekod pengeluaran eKompaun.'],
        'licences' => ['id' => '97dbf6e9-8450-11ef-868f-b883034ed764', 'dates' => true, 'notice' => null],
        'rental' => ['id' => '46b5b9e9-7661-11ef-b169-566f741f0006', 'dates' => true, 'notice' => null],
        'other' => ['id' => '0c1d5e58-8275-11ef-868f-b883034ed764', 'dates' => true, 'notice' => null],
        'expenditure' => ['id' => env('SKB_EXPENDITURE_DATASET_ID'), 'dates' => true, 'notice' => 'Endpoint perbelanjaan bertindih dengan terimaan bukan hasil dalam dokumen. Menunggu pengesahan penyedia API.'],
        'procurement' => ['id' => 'b7a8d19c-74aa-11ef-bd51-b883034ed764', 'dates' => true, 'notice' => null],
        'payments' => ['id' => '5256fed6-750a-11ef-b169-566f741f0006', 'dates' => true, 'notice' => null],
        'assets' => ['id' => '546c91c4-5f75-11ef-b169-566f741f0006', 'dates' => false, 'notice' => 'Sumber aset tidak menggunakan penapis tarikh. Tempoh data perlu disahkan.'],
        'stock' => ['id' => 'e3765f09-5f8b-11ef-b169-566f741f0006', 'dates' => true, 'notice' => null],
        'debtors' => ['id' => '60f5a84e-615e-11ef-b169-566f741f0006', 'dates' => true, 'notice' => 'Pengelasan sipiutang mengikut dokumen; perlu pengesahan pihak kewangan.'],
        'funds' => ['id' => null, 'dates' => false, 'notice' => 'Parameter dan skop jabatan Kumpulan Wang menunggu pengesahan penyedia API.'],
        'deposits' => ['id' => 'b17fabd6-64ee-11ef-b169-566f741f0006', 'dates' => true, 'notice' => null],
    ],
];
