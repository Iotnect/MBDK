<?php

namespace App\Services;

use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class DssSession
{
    public function configured(): bool
    {
        return filled(config('cctv.username')) && filled(config('cctv.password'));
    }

    public function token(): string
    {
        abort_unless($this->configured(), 503, 'Credentials DSS belum dikonfigurasi pada backend.');
        try {
            return Cache::lock($this->cacheKey().'.lock', 60)->block(25, function (): string {
                $session = Cache::get($this->cacheKey());
                if (is_array($session)) {
                    $token = Crypt::decryptString($session['token']);
                    if (now()->timestamp - $session['touched'] < 20) {
                        return $token;
                    }

                    $refresh = now()->timestamp - $session['refreshed'] >= 1200;
                    $response = $refresh
                        ? $this->request('POST', '/brms/api/v1.0/accounts/updateToken', [], $token)
                        : $this->request('PUT', '/brms/api/v1.0/accounts/keepalive', ['token' => $token], $token);
                    if ($response->successful() && $response->json('code') === 1000) {
                        if ($refresh) {
                            $token = $response->json('data.token');
                            abort_unless(is_string($token) && $token !== '', 502, 'Respons pembaharuan sesi DSS tidak sah.');
                            $session['refreshed'] = now()->timestamp;
                        }
                        $this->saveSession($token, $session['refreshed']);

                        return $token;
                    }

                    Cache::forget($this->cacheKey());
                    abort_unless(in_array($response->status(), [401, 403], true)
                        || in_array($response->json('code'), [1103, 7000], true), 502, 'Penyelenggaraan sesi DSS gagal.');
                }

                return $this->authenticate();
            });
        } catch (LockTimeoutException) {
            abort(503, 'Sesi DSS sedang diperbaharui. Cuba semula sebentar lagi.');
        }
    }

    public function streamUrl(string $camera): string
    {
        $channel = config('cctv.cameras.'.$camera.'.channel');
        abort_unless(is_string($channel), 404);
        $streamType = config('cctv.cameras.'.$camera.'.stream_type', config('cctv.stream_type'));
        abort_unless(in_array($streamType, [1, 2, 3], true), 503, 'Pilihan stream DSS tidak sah.');
        $path = '/brms/api/v1.1/video/live/channel/'.$channel.'/hls';
        $parameters = ['streamType' => $streamType, 'protocol' => 'https'];
        $response = $this->request('GET', $path, $parameters, $this->token());
        if ($response->status() === 401 || $response->json('code') === 7000) {
            Cache::forget($this->cacheKey());
            $response = $this->request('GET', $path, $parameters, $this->token());
        }
        abort_unless($response->successful() && $response->json('code') === 1000, 502, 'DSS tidak membenarkan stream kamera ini. Semak akses channel dan pilihan stream.');
        $url = $response->json('data.streamUrl');
        abort_unless(is_string($url) && $url !== '', 502, 'DSS tidak memulangkan streamUrl.');

        return $url;
    }

    private function authenticate(): string
    {
        $username = config('cctv.username');
        $challenge = $this->request('POST', '/brms/api/v1.0/accounts/authorize', [
            'userName' => $username, 'ipAddress' => '', 'clientType' => 'WINPC_V2',
        ]);
        $data = $challenge->json();
        abort_unless(is_array($data) && is_string($data['realm'] ?? null)
            && is_string($data['randomKey'] ?? null) && is_string($data['publickey'] ?? null), 502, 'Cabaran login DSS tidak lengkap.');
        $passwordHash = md5(config('cctv.password'));
        $realmHash = md5($username.':'.$data['realm'].':'.md5(md5($username.$passwordHash)));
        $signature = md5($realmHash.':'.$data['randomKey']);
        $publicKey = str_contains($data['publickey'], 'BEGIN PUBLIC KEY') ? $data['publickey']
            : "-----BEGIN PUBLIC KEY-----\n".chunk_split($data['publickey'], 64, "\n").'-----END PUBLIC KEY-----';
        $response = $this->request('POST', '/brms/api/v1.0/accounts/authorize', [
            'mac' => config('cctv.client_mac'), 'deviceSN' => '', 'signature' => $signature,
            'userName' => $username, 'randomKey' => $data['randomKey'], 'publicKey' => '',
            'secretKey' => $this->encrypt($publicKey, Str::random(32)),
            'secretVector' => $this->encrypt($publicKey, Str::random(16)),
            'ipAddress' => '', 'clientType' => 'WINPC_V2', 'userType' => '0', 'loginType' => config('cctv.login_type'),
        ]);
        $token = $response->json('data.token') ?? $response->json('token');
        abort_unless($response->successful() && is_string($token) && $token !== ''
            && in_array($response->json('code'), [null, 1000], true), 502, 'Login DSS gagal. Semak credentials pada backend.');
        $this->saveSession($token, now()->timestamp);

        return $token;
    }

    private function encrypt(string $publicKey, string $plaintext): string
    {
        $encrypted = '';
        abort_unless(openssl_public_encrypt($plaintext, $encrypted, $publicKey, OPENSSL_PKCS1_PADDING), 502, 'Kunci awam DSS tidak sah.');

        return base64_encode($encrypted);
    }

    /** @param array<string, mixed> $parameters */
    private function request(string $method, string $path, array $parameters, ?string $token = null): Response
    {
        $baseUrl = rtrim(config('cctv.base_url'), '/');
        abort_unless(parse_url($baseUrl, PHP_URL_SCHEME) === 'https', 503, 'Gunakan alamat API DSS HTTPS.');
        try {
            return Http::acceptJson()->connectTimeout(8)->timeout(12)->withoutRedirecting()
                ->withOptions(['verify' => DssTls::verification()])
                ->withHeaders($token !== null ? ['X-Subject-Token' => $token] : [])
                ->send($method, $baseUrl.$path, [$method === 'GET' ? 'query' : 'json' => $parameters]);
        } catch (ConnectionException) {
            abort(502, 'Sambungan API DSS gagal. Semak rangkaian dan sijil HTTPS pada backend.');
        }
    }

    private function saveSession(string $token, int $refreshed): void
    {
        Cache::put($this->cacheKey(), [
            'token' => Crypt::encryptString($token), 'touched' => now()->timestamp, 'refreshed' => $refreshed,
        ], now()->addMinutes(30));
    }

    private function cacheKey(): string
    {
        return 'dss.session.'.hash('sha256', config('cctv.base_url').'|'.config('cctv.username'));
    }
}
