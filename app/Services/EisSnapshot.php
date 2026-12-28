<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class EisSnapshot
{
    /** A sync takes about a minute; one cut off by a server update must not block the next ones for long. */
    public const LOCK_MINUTES = 10;

    public function __construct(private EisClient $client) {}

    /** @return array<string, mixed> */
    public function sync(int $year, bool $details = false): array
    {
        $lock = Cache::lock('eis-sync-'.$year, self::LOCK_MINUTES * 60);
        if (! $lock->get()) {
            throw new RuntimeException('EIS sync is already running for this year.');
        }

        try {
            $issued = $this->client->fetch($year);
            $issuedDetails = $details ? $this->client->fetch($year, details: true) : [];
            $paid = [];
            $paidDetails = [];
            $months = $year === now('Asia/Kuala_Lumpur')->year ? now('Asia/Kuala_Lumpur')->month : 12;
            for ($month = 1; $month <= $months; $month++) {
                array_push($paid, ...$this->client->fetch($year, paid: true, month: $month));
                if ($details) {
                    array_push($paidDetails, ...$this->client->fetch($year, paid: true, details: true, month: $month));
                }
            }

            $snapshot = [
                'year' => $year,
                'paymentMonthsThrough' => $months,
                'receivedAt' => now()->toIso8601String(),
                'issued' => $issued,
                'paid' => $paid,
                'issuedDetails' => $issuedDetails,
                'paidDetails' => $paidDetails,
                'hasDetails' => $details,
            ];
            DB::table('eis_snapshots')->upsert([
                ...$this->identity($year),
                'encrypted_payload' => Crypt::encryptString(json_encode($snapshot, JSON_THROW_ON_ERROR)),
                'updated_at' => now(),
            ], ['council_id', 'ref_source', 'year'], ['encrypted_payload', 'updated_at']);

            return $snapshot;
        } finally {
            $lock->release();
        }
    }

    /** @return array<string, mixed>|null */
    public function read(int $year): ?array
    {
        $contents = DB::table('eis_snapshots')->where($this->identity($year))->value('encrypted_payload');

        return $contents === null ? null : json_decode(Crypt::decryptString($contents), true, 32, JSON_THROW_ON_ERROR);
    }

    /** @return array{council_id: string, ref_source: string, year: int} */
    private function identity(int $year): array
    {
        return ['council_id' => config('services.eis.council_id'), 'ref_source' => config('services.eis.ref_source'), 'year' => $year];
    }
}
