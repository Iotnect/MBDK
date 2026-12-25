<?php

namespace App\Http\Controllers;

use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class DashboardSourceController extends Controller
{
    private const KLANG_LOCATION = 'Ds054';

    private const GIS_LAYERS = [
        'SEMPADAN DAERAH KLANG',
        'SEMPADAN MBDK',
        'LAMPU ISYARAT',
        'HOTSPOT BANJIR',
    ];

    public function weather(): JsonResponse
    {
        $today = today('Asia/Kuala_Lumpur');
        $firstDate = $today->toDateString();
        $lastDate = $today->addDays(6)->toDateString();

        return $this->sourceResponse('weather-klang-'.$firstDate, 'MET Malaysia / data.gov.my', function () use ($firstDate, $lastDate): array {
            $rows = $this->fetch('https://api.data.gov.my/weather/forecast/', [
                'filter' => self::KLANG_LOCATION.'@location__location_id',
                'sort' => 'date',
                'limit' => 7,
            ]);
            abort_unless(array_is_list($rows), 502, 'Format respons MET Malaysia tidak dikenali.');

            $forecast = [];
            foreach ($rows as $row) {
                if (data_get($row, 'location.location_id') !== self::KLANG_LOCATION) {
                    continue;
                }
                $date = $row['date'] ?? null;
                if (! is_string($date) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/D', $date) || $date < $firstDate || $date > $lastDate) {
                    continue;
                }
                $summary = $row['summary_forecast'] ?? null;
                if (! is_string($summary) || trim($summary) === '') {
                    continue;
                }
                $forecast[$date] = [
                    'date' => $date,
                    'summary' => $summary,
                    'minTemp' => is_int($row['min_temp'] ?? null) ? $row['min_temp'] : null,
                    'maxTemp' => is_int($row['max_temp'] ?? null) ? $row['max_temp'] : null,
                ];
            }
            abort_if($rows !== [] && $forecast === [], 502, 'Ramalan semasa untuk daerah Klang tidak tersedia.');
            ksort($forecast);

            return array_values($forecast);
        });
    }

    public function gis(): JsonResponse
    {
        return $this->sourceResponse('gis-mbdk', 'ArcGIS MBDK', function (): array {
            $webMap = $this->fetch(
                'https://gesweb.mpklang.gov.my/portal/sharing/rest/content/items/03b4fafac39247be9a52cbdfb45d3359/data',
                ['f' => 'json'],
            );
            $layers = $webMap['operationalLayers'] ?? null;
            abort_unless(is_array($layers) && array_is_list($layers), 502, 'Katalog GIS MBDK tidak tersedia.');

            $titles = array_filter(array_column($layers, 'title'), is_string(...));

            return array_values(array_intersect(self::GIS_LAYERS, $titles));
        });
    }

    public function gisFeatures(string $layer): JsonResponse
    {
        $sources = [
            'district' => ['https://gis.mpklang.gov.my/server/rest/services/Hosted/sempadan_daerah_klang/FeatureServer/0', 'nam'],
            'council' => ['https://gis.mpklang.gov.my/server/rest/services/Hosted/SEMPADAN_MPK_region/FeatureServer/0', 'nam'],
            'signals' => ['https://gis.mpklang.gov.my/server/rest/services/Jabatan_Kejuruteraan/JABATAN_KEJURUTERAAN_ver_2/FeatureServer/3', 'LOKASI,KOD_SIMPANG'],
            'flood-hotspots' => ['https://gis.mpklang.gov.my/server/rest/services/Jabatan_Kejuruteraan/JABATAN_KEJURUTERAAN_ver_2/FeatureServer/11', 'LOKASI,KATEGORI,TARIKH'],
        ];
        abort_unless(isset($sources[$layer]), 404);
        [$url, $fields] = $sources[$layer];

        return $this->sourceResponse('gis-features-v1-'.$layer, 'GIS MBDK', function () use ($url, $fields): array {
            $index = $this->fetch($url.'/query', ['where' => '1=1', 'returnIdsOnly' => 'true', 'f' => 'json']);
            abort_if(isset($index['error']) || ! array_key_exists('objectIds', $index), 502, 'Senarai objek GIS tidak tersedia.');
            $ids = $index['objectIds'] ?? [];
            abort_unless(is_array($ids) && array_is_list($ids) && count($ids) <= 20000, 502, 'Senarai objek GIS tidak tersedia.');
            foreach ($ids as $id) {
                abort_unless(is_int($id) && $id >= 0, 502, 'Senarai objek GIS tidak sah.');
            }
            $features = [];
            foreach (array_chunk($ids, 200) as $chunk) {
                $data = $this->fetch($url.'/query', [
                    'objectIds' => implode(',', $chunk),
                    'outFields' => $fields,
                    'returnGeometry' => 'true',
                    'outSR' => 4326,
                    'f' => 'geojson',
                ]);
                abort_unless(($data['type'] ?? null) === 'FeatureCollection' && is_array($data['features'] ?? null)
                    && array_is_list($data['features']) && empty($data['exceededTransferLimit']), 502, 'Geometri GIS tidak tersedia.');
                abort_unless(count($data['features']) === count($chunk), 502, 'Data GIS tidak lengkap.');
                foreach ($data['features'] as $feature) {
                    abort_unless(is_array($feature) && ($feature['type'] ?? null) === 'Feature'
                        && is_array($feature['properties'] ?? null) && is_array($feature['geometry'] ?? null)
                        && in_array($feature['geometry']['type'] ?? null, ['Point', 'MultiPoint', 'Polygon', 'MultiPolygon'], true)
                        && is_array($feature['geometry']['coordinates'] ?? null), 502, 'Geometri GIS tidak sah.');
                }
                array_push($features, ...$data['features']);
            }

            return $features;
        });
    }

    public function traffic(): JsonResponse
    {
        return $this->sourceResponse('traffic-ppk-v3', 'PPK Technology', function (): array {
            $rows = $this->fetch('https://mbdk.ppktechnology.org/Home/GetAreas');
            abort_unless(array_is_list($rows), 502, 'Format respons PPK tidak dikenali.');

            $junctions = [];
            foreach ($rows as $row) {
                $id = data_get($row, 'areaId');
                $name = data_get($row, 'areaName');
                if ((! is_string($id) && ! is_int($id)) || trim((string) $id) === '' || ! is_string($name) || trim($name) === '') {
                    continue;
                }
                $latitude = filter_var($row['latitude'] ?? null, FILTER_VALIDATE_FLOAT);
                $longitude = filter_var($row['longitude'] ?? null, FILTER_VALIDATE_FLOAT);
                try {
                    $alarmResponse = Http::acceptJson()->connectTimeout(3)->timeout(5)->withoutRedirecting()
                        ->get('https://mbdk.ppktechnology.org/Home/GetAlarmStatus', ['areaId' => (string) $id]);
                    $alarm = $alarmResponse->successful() ? $alarmResponse->json() : null;
                } catch (ConnectionException) {
                    $alarm = null;
                }
                $junctions[$id] = [
                    'latitude' => $latitude !== false && $latitude >= -90 && $latitude <= 90 ? $latitude : null,
                    'longitude' => $longitude !== false && $longitude >= -180 && $longitude <= 180 ? $longitude : null,
                    'alarmStatus' => is_string($alarm['alarmStatus'] ?? null) ? $alarm['alarmStatus'] : null,
                    'alarmDate' => is_string($alarm['alarmDate'] ?? null) && $alarm['alarmDate'] !== '-' ? $alarm['alarmDate'] : null,
                    'id' => (string) $id,
                    'name' => trim($name),
                    'status' => match ($row['status'] ?? null) {
                        'Active' => 'active',
                        'Non Active' => 'inactive',
                        default => 'unknown',
                    },
                ];
            }
            abort_if($rows !== [] && $junctions === [], 502, 'Format persimpangan PPK tidak dikenali.');

            return array_values($junctions);
        });
    }

    public function floodCameras(): JsonResponse
    {
        // JPS prohibits republishing its images without authorization, so they stay off until it is granted.
        $showImages = config('services.jps.camera_images') === true;

        return $this->sourceResponse('flood-cameras-klang-v3-'.($showImages ? 'images' : 'details'), 'Info Banjir JPS Selangor', function () use ($showImages): array {
            $rows = $this->fetch('https://infobanjirjps.selangor.gov.my/JPSAPI/api/CCTVS/GetCCTVsByDistrict/6');
            abort_unless(array_is_list($rows), 502, 'Format respons kamera JPS tidak dikenali.');

            $cameras = [];
            foreach ($rows as $row) {
                if (data_get($row, 'isEnabled') !== true || data_get($row, 'districtId') !== 6) {
                    continue;
                }
                $id = $row['id'] ?? null;
                $name = $row['cameraName'] ?? null;
                if ((! is_int($id) && ! is_string($id)) || trim((string) $id) === '' || ! is_string($name) || trim($name) === '') {
                    continue;
                }
                $online = $row['isOnline'] ?? null;
                $river = $row['mainRiverBasin'] ?? null;
                $cameras[$id] = [
                    'id' => (string) $id,
                    'name' => trim($name),
                    'online' => is_bool($online) ? $online : null,
                    'river' => is_string($river) && trim($river) !== '' ? trim($river) : null,
                    'updatedAt' => $this->localTimestamp($row['lastUpdate'] ?? null),
                    'imageUrl' => $showImages ? $this->floodCameraImage((string) $id, $row['imageUrl'] ?? null) : null,
                    'latitude' => $this->coordinate($row['latitude'] ?? null, 90),
                    'longitude' => $this->coordinate($row['longitude'] ?? null, 180),
                ];
            }

            return array_values($cameras);
        });
    }

    public function airQuality(): JsonResponse
    {
        return $this->sourceResponse('air-quality-klang-v2', 'APIMS · Jabatan Alam Sekitar', function (): array {
            $payload = $this->fetch('https://eqms.doe.gov.my/api3/publicportalapims/mapcaqm');
            $stations = $payload['data'] ?? null;
            abort_unless(is_array($stations) && array_is_list($stations), 502, 'Format respons APIMS tidak dikenali.');

            foreach ($stations as $station) {
                if (data_get($station, 'STATION_ID') !== 'CA21B' || data_get($station, 'STATE_ID') !== 10) {
                    continue;
                }
                $index = $station['API'] ?? null;
                $recordedAt = $station['RECORD_DT'] ?? null;
                if (($station['STATION_STATUS'] ?? null) !== 1 || ! is_int($index) || $index < 0 || ! is_string($recordedAt) || ! preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/D', $recordedAt)) {
                    return [];
                }
                $format = 'Y-m-d\TH:i:s';
                $observedAt = DateTimeImmutable::createFromFormat($format, $recordedAt, new DateTimeZone('Asia/Kuala_Lumpur'));
                if ($observedAt === false || $observedAt->format($format) !== $recordedAt) {
                    return [];
                }

                return [[
                    'station' => 'Klang',
                    'latitude' => $this->coordinate($station['LATITUDE'] ?? null, 90),
                    'longitude' => $this->coordinate($station['LONGITUDE'] ?? null, 180),
                    'index' => $index,
                    'category' => match ($station['CLASS'] ?? null) {
                        'Good' => 'Baik',
                        'Moderate' => 'Sederhana',
                        'Unhealthy' => 'Tidak sihat',
                        'Very Unhealthy' => 'Sangat tidak sihat',
                        'Hazardous' => 'Berbahaya',
                        default => null,
                    },
                    'observedAt' => $observedAt->format(DATE_ATOM),
                ]];
            }

            return [];
        });
    }

    private function localTimestamp(mixed $value): ?string
    {
        if (! is_string($value) || ! preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/', $value, $match)) {
            return null;
        }
        $format = 'Y-m-d\TH:i:s';
        $timestamp = DateTimeImmutable::createFromFormat($format, $match[0], new DateTimeZone('Asia/Kuala_Lumpur'));

        return $timestamp !== false && $timestamp->format($format) === $match[0] ? $timestamp->format(DATE_ATOM) : null;
    }

    /** Accepts only the camera's own picture on the JPS host, and always over HTTPS. */
    private function floodCameraImage(string $id, mixed $url): ?string
    {
        $address = 'infobanjirjps.selangor.gov.my/InfoBanjir.WebAdmin/CCTV_Image/'.$id.'.jpg';

        return ctype_digit($id) && in_array($url, ['http://'.$address, 'https://'.$address], true) ? 'https://'.$address : null;
    }

    private function coordinate(mixed $value, int $limit): ?float
    {
        if (! is_int($value) && ! is_float($value) && ! is_string($value)) {
            return null;
        }

        $coordinate = filter_var($value, FILTER_VALIDATE_FLOAT);

        return $coordinate !== false && is_finite($coordinate) && abs($coordinate) <= $limit ? $coordinate : null;
    }

    /**
     * @param  array<string, string|int>  $query
     * @return array<array-key, mixed>
     */
    private function fetch(string $url, array $query = []): array
    {
        try {
            $response = Http::acceptJson()->connectTimeout(4)->timeout(9)->withoutRedirecting()->get($url, $query);
        } catch (ConnectionException) {
            abort(502, 'Sambungan ke sumber data gagal.');
        }

        abort_unless($response->successful(), 502, 'Sumber data tidak tersedia.');
        $payload = $response->json();
        abort_unless(is_array($payload), 502, 'Format sumber data tidak dikenali.');

        return $payload;
    }

    /** @param callable(): array<array-key, mixed> $load */
    private function sourceResponse(string $key, string $source, callable $load): JsonResponse
    {
        $snapshot = Cache::remember('dashboard-source:v2:'.$key, 300, fn (): array => [
            'data' => $load(),
            'meta' => ['source' => $source, 'receivedAt' => now()->toIso8601String()],
        ]);

        return response()->json($snapshot)->header('Cache-Control', 'private, no-store');
    }
}
