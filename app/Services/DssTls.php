<?php

namespace App\Services;

class DssTls
{
    public static function verification(): bool|string
    {
        if ($path = config('cctv.ca_bundle')) {
            abort_unless(is_string($path) && is_readable($path), 503, 'Fail sijil DSS tidak dapat dibaca.');

            return $path;
        }

        $encoded = config('cctv.ca_pem_base64');
        if (! is_string($encoded) || $encoded === '') {
            return true;
        }

        $pem = base64_decode($encoded, true);
        abort_unless(is_string($pem) && openssl_x509_read($pem) !== false, 503, 'Sijil DSS pada backend tidak sah.');
        $path = storage_path('app/private/dss-'.hash('sha256', $pem).'.pem');
        if (! is_file($path)) {
            if (! is_dir(dirname($path))) {
                mkdir(dirname($path), 0700, true);
            }
            abort_if(file_put_contents($path, $pem, LOCK_EX) === false, 503, 'Sijil DSS tidak dapat disediakan.');
        }

        return $path;
    }
}
