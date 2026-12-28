<?php

return [
    'portal_forms' => [
        'smart-city' => env('SMART_CITY_FORM_URL'),
        'parking-warta' => env('PARKING_WARTA_FORM_URL'),
    ],
    'smart_city' => [
        'workbook' => env('SMART_CITY_WORKBOOK_URL'),
        'carbon' => env('SMART_CITY_CARBON_URL'),
        'safe' => env('SMART_CITY_SAFE_URL'),
        'folder' => env('SMART_CITY_FOLDER_URL'),
    ],

    'eis' => [
        'enabled' => env('EIS_ENABLED', false),
        'secret_key' => env('EIS_SECRET_KEY'),
        'council_id' => env('EIS_COUNCIL_ID', 'MPK'),
        'ref_source' => env('EIS_REF_SOURCE', 'K'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'sb_lighting' => [
        'base_url' => env('SB_LIGHTING_BASE_URL'),
        'username' => env('SB_LIGHTING_USERNAME'),
        'password' => env('SB_LIGHTING_PASSWORD'),
        'project_id' => env('SB_LIGHTING_PROJECT_ID'),
        'public_key' => env('SB_LIGHTING_PUBLIC_KEY'),
    ],

    'jps' => [
        'camera_images' => (bool) env('JPS_CAMERA_IMAGES_ENABLED', false),
    ],

];
