<?php

return [
    'enabled' => env('CCTV_ENABLED', false),
    'api_key' => env('CCTV_API_KEY'),
    'host' => env('DSS_STREAM_HOST', '183.171.230.50'),
    'port' => (int) env('DSS_STREAM_PORT', 7096),
    'ca_bundle' => env('DSS_CA_BUNDLE'),
    'ca_pem_base64' => env('DSS_CA_PEM_BASE64'),
    'base_url' => env('DSS_BASE_URL', 'https://183.171.230.50'),
    'username' => env('DSS_USERNAME'),
    'password' => env('DSS_PASSWORD'),
    'client_mac' => env('DSS_CLIENT_MAC', 'C8:D9:D2:16:AF:F6'),
    'login_type' => env('DSS_LOGIN_TYPE', '1'),
    'stream_type' => (int) env('DSS_STREAM_TYPE', 3),
    'cameras' => [
        'cam1' => ['name' => 'Krematorium · CAM 1', 'channel' => '1000004$1$0$0', 'resource' => '1000004$0'],
        'cam2' => ['name' => 'Krematorium · CAM 2', 'channel' => '1000004$1$0$1', 'resource' => '1000004$1'],
        'cam3' => ['name' => 'Stadium Suleiman · Pintu Masuk', 'channel' => '1000014$1$0$0', 'resource' => '1000014$0'],
        'cam4' => ['name' => 'Stadium Suleiman · Tempat Duduk', 'channel' => '1000014$1$0$1', 'resource' => '1000014$1', 'stream_type' => 1],
        'cam5' => ['name' => 'Tengku Kelana · IPC', 'channel' => '1000045$1$0$0', 'resource' => '1000045$0', 'stream_type' => 2],
        'cam6' => ['name' => 'Tengku Kelana · Tangga 2', 'channel' => '1000045$1$0$6', 'resource' => '1000045$6', 'stream_type' => 2],
        'cam7' => ['name' => 'Tengku Kelana · Kaunter Pertanyaan', 'channel' => '1000045$1$0$15', 'resource' => '1000045$15', 'stream_type' => 2],
        'cam8' => ['name' => 'Jalan Raya Barat · Laluan Belakang 2', 'channel' => '1000047$1$0$0', 'resource' => '1000047$0', 'stream_type' => 2],
        'cam9' => ['name' => 'Jalan Raya Barat · Pintu Utama JPB', 'channel' => '1000047$1$0$4', 'resource' => '1000047$4', 'stream_type' => 2],
        'cam10' => ['name' => 'Jalan Raya Barat · Parkir 1', 'channel' => '1000047$1$0$6', 'resource' => '1000047$6', 'stream_type' => 2],
    ],
];
