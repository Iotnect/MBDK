<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Reads the SB Lighting platform. Only the read endpoints below may be called:
 * the same vendor API can switch off or dim every lamp in the project.
 */
class SbLightingClient
{
    private const LOGIN = '/api/login';

    private const DEVICE_COUNTS = '/api/v1.0/device/countTheDeviceNumberOfStates/';

    private const LAMPS = '/api/v1.0/lcuActor/mapPageList';

    private const LAMP_PAGE_SIZE = 500;

    private const MAX_LAMP_PAGES = 100;

    private const DEVICE_ACTIVE = 1;

    /** Leaves room for the last batch of pages inside PHP's 30 second limit. */
    private const TIME_BUDGET_SECONDS = 15;

    public function isConfigured(): bool
    {
        foreach (['username', 'password', 'project_id', 'public_key'] as $key) {
            if (! filled(config('services.sb_lighting.'.$key))) {
                return false;
            }
        }

        return Str::isUrl((string) config('services.sb_lighting.base_url'), ['http', 'https']);
    }

    /**
     * Mirrors the cellular LCU tab of the vendor's Device Overview screen.
     * The controller breakdowns are null when the vendor did not return the complete list.
     *
     * @return array{
     *     total: int, enabled: int, inactive: int, online: int, offline: int, onlineRate: float|null,
     *     lighting: array{total: int, lit: int, rate: float|null},
     *     onlineControllers: array{single: int, dual: int}|null,
     *     offlineControllers: array{off: int, unknown: int, other: int}|null
     * }
     */
    public function snapshot(): array
    {
        if (! $this->isConfigured()) {
            throw new RuntimeException('SB Lighting integration is not configured.');
        }

        $deadline = microtime(true) + self::TIME_BUDGET_SECONDS;
        $token = $this->login();
        $projectId = (string) config('services.sb_lighting.project_id');

        $responses = Http::pool(fn (Pool $pool): array => [
            $this->prepare($pool->as('counts'), $token)->get(self::DEVICE_COUNTS.rawurlencode($projectId)),
            $this->prepare($pool->as('lamps'), $token)->post(self::LAMPS, $this->lampQuery(1)),
        ]);

        $counts = $this->counts($this->payload($responses['counts']));
        $controllers = $this->controllers($this->lampRows($this->payload($responses['lamps']), $token, $deadline));
        // A breakdown that disagrees with the totals shown beside it would only mislead.
        $agrees = $controllers !== null
            && array_sum($controllers['onlineControllers']) === $counts['online']
            && array_sum($controllers['offlineControllers']) === $counts['offline'];

        return [...$counts, ...($agrees ? $controllers : ['onlineControllers' => null, 'offlineControllers' => null])];
    }

    /** Logs in for every snapshot because the vendor does not document how long a token lasts. */
    private function login(): string
    {
        $key = preg_replace('/-----[^-]+-----|\s+/', '', (string) config('services.sb_lighting.public_key'));
        $publicKey = openssl_pkey_get_public("-----BEGIN PUBLIC KEY-----\n".chunk_split((string) $key, 64, "\n").'-----END PUBLIC KEY-----');
        if ($publicKey === false || ! openssl_public_encrypt((string) config('services.sb_lighting.password'), $encrypted, $publicKey)) {
            throw new RuntimeException('SB Lighting public key is not valid.');
        }

        try {
            $response = $this->prepare(Http::createPendingRequest())
                ->withHeaders(['clientType' => 'web', 'serverType' => 'system'])
                ->post(self::LOGIN, [
                    'username' => config('services.sb_lighting.username'),
                    'password' => base64_encode($encrypted),
                ]);
        } catch (ConnectionException) {
            throw new RuntimeException('SB Lighting connection failed.');
        }

        // The document names both the response body and the response header as the token's location.
        $token = $this->payload($response) === null ? null : $response->json('data');
        $token = is_string($token) && $token !== '' ? $token : $response->header('authorization');
        if (! $response->successful() || $response->json('type') === false || $token === '') {
            throw new RuntimeException('SB Lighting rejected the login.');
        }

        return $token;
    }

    private function prepare(PendingRequest $request, ?string $token = null): PendingRequest
    {
        $request->baseUrl(rtrim((string) config('services.sb_lighting.base_url'), '/'))
            ->acceptJson()->asJson()->connectTimeout(4)->timeout(8)->withoutRedirecting();

        return $token === null ? $request : $request->withHeaders([
            'authorization' => $token,
            'projectId' => (string) config('services.sb_lighting.project_id'),
        ]);
    }

    /** @return array<string, int|string> */
    private function lampQuery(int $page): array
    {
        return [
            'projectId' => (string) config('services.sb_lighting.project_id'),
            'current' => $page,
            'size' => self::LAMP_PAGE_SIZE,
        ];
    }

    /** Returns the data of a successful response with normalised keys, or null. */
    private function payload(mixed $response): mixed
    {
        if (! $response instanceof Response || ! $response->successful()) {
            return null;
        }
        $body = $this->normaliseKeys($response->json());

        return is_array($body) && ($body['type'] ?? null) !== false ? $body['data'] ?? null : null;
    }

    /** The document spells the same field as "Device Name", "deviceName" and "Lat", so keys are compared without case or spaces. */
    private function normaliseKeys(mixed $value): mixed
    {
        if (! is_array($value)) {
            return $value;
        }
        $normalised = [];
        foreach ($value as $key => $item) {
            $normalised[is_string($key) ? strtolower(str_replace(' ', '', $key)) : $key] = $this->normaliseKeys($item);
        }

        return $normalised;
    }

    /** @return array{total: int, enabled: int, inactive: int, online: int, offline: int, onlineRate: float|null, lighting: array{total: int, lit: int, rate: float|null}} */
    private function counts(mixed $data): array
    {
        $total = $this->count(data_get($data, 'dclcu.lcutotal'));
        $enabled = $this->count(data_get($data, 'dclcu.lcuenabletotal'));
        $online = $this->count(data_get($data, 'dclcu.lcuonlinetotal'));
        $lamps = $this->count(data_get($data, 'lamp.lamptotal'));
        $lit = $this->count(data_get($data, 'lamp.lightingtotal'));
        if ($total === null || $enabled === null || $online === null || $lamps === null || $lit === null
            || $enabled > $total || $online > $enabled || $lit > $lamps) {
            throw new RuntimeException('SB Lighting returned no usable device counts.');
        }

        return [
            'total' => $total,
            'enabled' => $enabled,
            'inactive' => $total - $enabled,
            'online' => $online,
            // The vendor's own offline total also counts inactive controllers; its screen does not.
            'offline' => $enabled - $online,
            'onlineRate' => $this->percentage($online, $enabled),
            'lighting' => ['total' => $lamps, 'lit' => $lit, 'rate' => $this->percentage($lit, $lamps)],
        ];
    }

    private function percentage(int $part, int $whole): ?float
    {
        return $whole > 0 ? round($part / $whole * 100, 1) : null;
    }

    /**
     * Null when any controller's state is missing, because it could not be placed in a breakdown.
     *
     * @param  list<array<string, mixed>>|null  $rows
     * @return array{onlineControllers: array{single: int, dual: int}, offlineControllers: array{off: int, unknown: int, other: int}}|null
     */
    private function controllers(?array $rows): ?array
    {
        if ($rows === null) {
            return null;
        }

        $online = ['single' => 0, 'dual' => 0];
        $offline = ['off' => 0, 'unknown' => 0, 'other' => 0];
        // A controller has one row for each lamp it drives.
        foreach (collect($rows)->groupBy('deviceid') as $lamps) {
            $controller = $lamps->first();
            $deviceStatus = $this->count($controller['devicestatus'] ?? null);
            $networkStatus = $this->count($controller['networkstatus'] ?? null);
            if ($deviceStatus === null || ! in_array($networkStatus, [0, 1], true)) {
                return null;
            }
            if ($deviceStatus !== self::DEVICE_ACTIVE) {
                continue;
            }
            if ($networkStatus === 1) {
                $online[$lamps->count() > 1 ? 'dual' : 'single']++;

                continue;
            }
            $offline[match ($this->count($controller['ls'] ?? null)) {
                2 => 'off',
                4 => 'unknown',
                default => 'other',
            }]++;
        }

        return ['onlineControllers' => $online, 'offlineControllers' => $offline];
    }

    /** @return list<array<string, mixed>>|null */
    private function lampRows(mixed $firstPage, string $token, float $deadline): ?array
    {
        $records = $this->records($firstPage);
        $total = $this->count(data_get($firstPage, 'total'));
        if ($records === null || $total === null) {
            return null;
        }

        // The provider may cap the page size below the one requested.
        $pages = $records === [] ? 0 : (int) ceil($total / count($records));
        if ($pages > self::MAX_LAMP_PAGES || ($pages === 0 && $total > 0)) {
            return null;
        }
        foreach (array_chunk($pages > 1 ? range(2, $pages) : [], 5) as $batch) {
            if (microtime(true) > $deadline) {
                return null;
            }
            $responses = Http::pool(fn (Pool $pool): array => array_map(
                fn (int $page) => $this->prepare($pool->as((string) $page), $token)->post(self::LAMPS, $this->lampQuery($page)),
                $batch,
            ));
            foreach ($batch as $page) {
                $data = $this->payload($responses[(string) $page] ?? null);
                $rows = $this->records($data);
                // A changed total means lamps were added or removed while the pages were being read.
                if ($rows === null || $this->count(data_get($data, 'total')) !== $total) {
                    return null;
                }
                array_push($records, ...$rows);
            }
        }

        $unique = [];
        foreach ($records as $row) {
            $id = $this->text($row['deviceid'] ?? null);
            if ($id === null) {
                return null;
            }
            $unique[$id.':'.($this->text($row['num'] ?? null) ?? '1')] = $row;
        }

        return count($unique) === $total ? array_values($unique) : null;
    }

    /** @return list<array<string, mixed>>|null */
    private function records(mixed $page): ?array
    {
        $rows = data_get($page, 'records');

        return is_array($rows) && array_is_list($rows) && array_filter($rows, is_array(...)) === $rows ? $rows : null;
    }

    private function count(mixed $value): ?int
    {
        $count = is_int($value) || is_float($value) || is_string($value) ? filter_var($value, FILTER_VALIDATE_INT) : false;

        return $count !== false && $count >= 0 ? $count : null;
    }

    private function text(mixed $value): ?string
    {
        $text = is_string($value) || is_int($value) ? trim((string) $value) : '';

        return $text === '' ? null : Str::limit($text, 200);
    }
}
