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
    ],
];
