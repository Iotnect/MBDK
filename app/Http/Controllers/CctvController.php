<?php

namespace App\Http\Controllers;

use App\Services\DssHlsProxy;
use App\Services\DssSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;

class CctvController extends Controller
{
    public function index(DssSession $dss): JsonResponse
    {
        $cameras = [];
        foreach (config('cctv.cameras') as $id => $definition) {
            $connected = Cache::has('cctv.connection.'.$id);
            $cameras[] = [
                'id' => $id, 'name' => $definition['name'], 'channel' => $definition['channel'],
                'source' => $connected ? route('cctv.media', ['camera' => $id], false) : null,
            ];
        }

        return response()->json(['data' => $cameras, 'automatic' => $dss->configured()]);
    }

    public function store(Request $request, string $camera, DssHlsProxy $proxy): JsonResponse
    {
        abort_unless(config('cctv.cameras.'.$camera), 404);
        $validated = $request->validate(['url' => ['required', 'string', 'max:4096', 'url:https']]);
        $proxy->validateSource($validated['url'], $camera);
        $this->saveConnection($camera, $validated['url'], false);

        return response()->json(['data' => ['source' => route('cctv.media', ['camera' => $camera], false)]]);
    }

    public function connect(string $camera, DssSession $dss, DssHlsProxy $proxy): JsonResponse
    {
        abort_unless(config('cctv.cameras.'.$camera), 404);
        $url = $dss->streamUrl($camera);
        $proxy->validateSource($url, $camera);
        $this->saveConnection($camera, $url, true);

        return response()->json(['data' => ['source' => route('cctv.media', ['camera' => $camera], false)]]);
    }

    private function saveConnection(string $camera, string $url, bool $automatic): void
    {
        Cache::put('cctv.connection.'.$camera, [
            'url' => Crypt::encryptString($url), 'nonce' => Str::random(32), 'automatic' => $automatic,
        ], now()->addHours(2));
    }

    public function destroy(string $camera): Response
    {
        abort_unless(config('cctv.cameras.'.$camera), 404);
        Cache::forget('cctv.connection.'.$camera);

        return response()->noContent();
    }

    public function media(Request $request, string $camera, DssHlsProxy $proxy, DssSession $dss): Response
    {
        abort_unless(config('cctv.cameras.'.$camera), 404);
        $connection = Cache::get('cctv.connection.'.$camera);
        abort_unless(is_array($connection), 404, 'Tampal streamUrl baharu untuk kamera ini.');
        $validated = $request->validate(['resource' => ['nullable', 'string', 'max:16384']]);

        if ($connection['automatic'] ?? false) {
            $dss->token();
        }

        return $proxy->fetch($camera, $connection, $validated['resource'] ?? null);
    }
}
