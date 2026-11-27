<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Validator;
use JsonException;
use RuntimeException;

class EisClient
{
    public const ENDPOINT = 'https://ekompaun.mbdk.gov.my/mbdk_eis/ServiceCompound.asmx';

    /** @return list<array<string, int|string>> */
    public function fetch(int $year, bool $paid = false, bool $details = false, ?int $month = null): array
    {
        if ($year < 2000 || $year > now('Asia/Kuala_Lumpur')->year || ($paid && ($month === null || $month < 1 || $month > 12))) {
            throw new RuntimeException('Invalid EIS reporting period.');
        }

        if (! config('services.eis.enabled') || ! filled(config('services.eis.secret_key'))) {
            throw new RuntimeException('EIS integration is not configured.');
        }

        $operation = $paid ? ($details ? 'GetPaidCompDetailYearly' : 'GetPaidCompYearly') : ($details ? 'GetCompDetailYearly' : 'GetCompYearly');
        $parameters = [
            'councilid' => config('services.eis.council_id'),
            'searchtype' => 'YEAR',
            'searchvalue' => (string) $year,
            'refsource' => config('services.eis.ref_source'),
            'secretkey' => config('services.eis.secret_key'),
        ];

        if ($paid) {
            $parameters['searchtype2'] = 'MONTH';
            $parameters['searchvalue2'] = (string) $month;
        }

        try {
            $response = Http::asForm()->acceptJson()->connectTimeout(5)->timeout(30)
                ->withoutRedirecting()
                ->retry(2, 250, fn (?\Throwable $exception): bool => $exception instanceof ConnectionException || ($exception instanceof RequestException && $exception->response->serverError()),
                    throw: false)
                ->post(self::ENDPOINT.'/'.$operation, $parameters);
        } catch (ConnectionException) {
            throw new RuntimeException('EIS connection failed.');
        }

        if (! $response->successful()) {
            throw new RuntimeException('EIS returned an unsuccessful response.');
        }

        try {
            $rows = json_decode(ltrim($response->body(), "\xEF\xBB\xBF"), true, 32, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new RuntimeException('EIS returned invalid JSON.');
        }

        if (! is_array($rows) || ! array_is_list($rows)) {
            throw new RuntimeException('EIS returned an invalid dataset.');
        }

        $result = [];
        foreach ($rows as $row) {
            if (! is_array($row) || array_key_exists('errorstr', $row)) {
                throw new RuntimeException('EIS rejected the request.');
            }

            $rules = [
                'JENISKMP' => ['required', 'string', 'max:100'],
                'JABATAN' => ['present', 'nullable', 'string', 'max:255'],
                'BULAN' => ['required', 'integer', 'between:1,12'],
                'TAHUN' => ['required', 'integer', 'in:'.$year],
                $paid ? 'JUMBYRKMP' : 'JUMKMP' => ['required', 'integer', 'min:0', 'max:2147483647'],
            ];
            if ($paid) {
                $rules['AMNBYRKMP'] = ['required', 'numeric', 'min:0', 'max:99999999999999.99'];
                $rules['BULAN'][] = 'in:'.$month;
            }
            if ($details) {
                foreach (['AKTA', 'PRGNAKTA', 'KODSALAH'] as $field) {
                    $rules[$field] = ['present', 'nullable', 'string', 'max:500'];
                }
            }
            if (Validator::make($row, $rules)->fails()) {
                throw new RuntimeException('EIS returned invalid record fields.');
            }

            $record = [
                'type' => $row['JENISKMP'],
                'department' => filled($row['JABATAN']) ? $row['JABATAN'] : 'Tidak dinyatakan',
                'month' => (int) $row['BULAN'],
                'year' => (int) $row['TAHUN'],
                'count' => (int) $row[$paid ? 'JUMBYRKMP' : 'JUMKMP'],
            ];
            if ($paid) {
                $record['amount'] = number_format((float) $row['AMNBYRKMP'], 2, '.', '');
            }
            if ($details) {
                $record['act'] = $row['AKTA'] ?? '';
                $record['actDescription'] = $row['PRGNAKTA'] ?? '';
                $record['offence'] = $row['KODSALAH'] ?? '';
            }
            $result[] = $record;
        }

        return $result;
    }
}
