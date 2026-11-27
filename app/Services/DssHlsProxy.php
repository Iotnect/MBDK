<?php

namespace App\Services;

use GuzzleHttp\Psr7\Uri;
use GuzzleHttp\Psr7\UriResolver;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

class DssHlsProxy
{
    public function validateSource(string $url, string $camera): void
    {
        $parts = parse_url($url);
        $resource = preg_quote(config('cctv.cameras.'.$camera.'.resource'), '~');
        parse_str($parts['query'] ?? '', $query);

        if (! $this->allowedTarget($url)
            || ! preg_match('~^/live/cameraid/'.$resource.'/substream/[0-3]\.m3u8$~', rawurldecode($parts['path'] ?? ''))
            || ! is_string($query['token'] ?? null) || $query['token'] === '') {
            throw ValidationException::withMessages(['url' => 'Gunakan streamUrl HTTPS baharu daripada DSS untuk kamera yang dipilih.']);
        }
    }

    /** @param array{url: string, nonce: string} $connection */
    public function fetch(string $camera, array $connection, ?string $resource, string $mediaRoute): Response
    {
        try {
            $url = Crypt::decryptString($connection['url']);
            if ($resource !== null) {
                $payload = json_decode(Crypt::decryptString($resource), true);
                abort_unless(is_array($payload) && ($payload['nonce'] ?? null) === $connection['nonce']
                    && ($payload['camera'] ?? null) === $camera && is_string($payload['url'] ?? null), 404);
                $url = $payload['url'];
            }
        } catch (DecryptException) {
            abort(404);
        }

        abort_unless($this->allowedTarget($url), 502, 'Alamat media DSS tidak dibenarkan.');

        $sink = fopen('php://temp/maxmemory:2097152', 'w+');
        abort_unless(is_resource($sink), 503, 'Storan sementara video tidak tersedia.');

        try {
            $upstream = Http::connectTimeout(5)->timeout(25)->withoutRedirecting()
                ->withOptions([
                    'verify' => DssTls::verification(),
                    'sink' => $sink,
                    'progress' => static function (int|float $total, int|float $downloaded): void {
                        abort_if(max($total, $downloaded) > 16 * 1024 * 1024, 502, 'Saiz media DSS melebihi had.');
                    },
                ])
                ->get($url);
        } catch (ConnectionException) {
            fclose($sink);
            abort(502, 'Sambungan DSS gagal. Semak akses server dan sijil HTTPS DSS pada backend.');
        } catch (\Throwable $exception) {
            fclose($sink);
            throw $exception;
        }

        if (! $upstream->successful()) {
            fclose($sink);
            $message = match ($upstream->status()) {
                401, 403 => 'DSS menolak akses stream. Tampal streamUrl baharu dan semak sesi Postman.',
                404 => 'Playlist atau video tidak tersedia pada DSS. Semak kamera dan pilihan stream.',
                default => 'Servis streaming DSS belum tersedia.',
            };
            abort(502, $message);
        }

        rewind($sink);
        $body = stream_get_contents($sink, 16 * 1024 * 1024 + 1);
        fclose($sink);
        abort_if(strlen($body) > 16 * 1024 * 1024, 502, 'Saiz media DSS melebihi had.');

        $isPlaylist = str_ends_with(parse_url($url, PHP_URL_PATH) ?? '', '.m3u8');
        if ($isPlaylist) {
            abort_unless(str_starts_with(ltrim($body), '#EXTM3U'), 502, 'Respons DSS bukan playlist HLS yang sah.');
            $body = $this->rewritePlaylist($body, $url, $camera, $connection['nonce'], $mediaRoute);
        }

        $type = $isPlaylist ? 'application/vnd.apple.mpegurl' : match (strtolower(pathinfo(parse_url($url, PHP_URL_PATH) ?? '', PATHINFO_EXTENSION))) {
            'ts' => 'video/mp2t', 'mp4', 'm4s' => 'video/mp4', 'aac' => 'audio/aac', default => 'application/octet-stream',
        };

        return response($body, 200, ['Content-Type' => $type, 'Cache-Control' => 'private, no-store']);
    }

    private function allowedTarget(string $url): bool
    {
        $parts = parse_url($url);

        return is_array($parts) && ($parts['scheme'] ?? '') === 'https'
            && ($parts['host'] ?? '') === config('cctv.host')
            && ($parts['port'] ?? 443) === config('cctv.port')
            && ! isset($parts['user']) && ! isset($parts['pass']) && ! isset($parts['fragment']);
    }

    private function rewritePlaylist(string $body, string $baseUrl, string $camera, string $nonce, string $mediaRoute): string
    {
        $rewrite = function (string $reference) use ($baseUrl, $camera, $nonce, $mediaRoute): string {
            $url = (string) UriResolver::resolve(new Uri($baseUrl), new Uri($reference));
            abort_unless($this->allowedTarget($url), 502, 'Playlist DSS merujuk alamat media yang tidak dibenarkan.');
            $resource = Crypt::encryptString(json_encode(['url' => $url, 'camera' => $camera, 'nonce' => $nonce], JSON_THROW_ON_ERROR));

            return route($mediaRoute, ['camera' => $camera, 'resource' => $resource], false);
        };

        return implode("\n", array_map(function (string $line) use ($rewrite): string {
            $line = trim($line);
            if ($line === '') {
                return $line;
            }
            if (str_starts_with($line, '#')) {
                return preg_replace_callback('/URI="([^"]+)"/', fn (array $matches): string => 'URI="'.$rewrite($matches[1]).'"', $line);
            }

            return $rewrite($line);
        }, explode("\n", $body)));
    }
}
