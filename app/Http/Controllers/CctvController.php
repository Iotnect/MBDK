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
    public function index(Request $request, DssSession $dss): JsonResponse
    {
        $cameras = [];
        foreach (config('cctv.cameras') as $id => $definition) {
            $connected = Cache::has($this->connectionKey($request, $id));
            $cameras[] = [
                'id' => $id, 'name' => $definition['name'], 'channel' => $definition['channel'],
                'source' => $connected ? route($this->mediaRoute($request), ['camera' => $id], false) : null,
            ];
        }

        return response()->json(['data' => $cameras, 'automatic' => $dss->configured()]);
    }

    public function store(Request $request, string $camera, DssHlsProxy $proxy): JsonResponse
    {
        abort_unless(config('cctv.cameras.'.$camera), 404);
        $validated = $request->validate(['url' => ['required', 'string', 'max:4096', 'url:https']]);
        $proxy->validateSource($validated['url'], $camera);
        $this->saveConnection($request, $camera, $validated['url'], false);

        return response()->json(['data' => ['source' => route('cctv.media', ['camera' => $camera], false)]]);
    }

    public function connect(Request $request, string $camera, DssSession $dss, DssHlsProxy $proxy): JsonResponse
    {
        abort_unless(config('cctv.cameras.'.$camera), 404);
        $url = $dss->streamUrl($camera);
        $proxy->validateSource($url, $camera);
        $this->saveConnection($request, $camera, $url, true);

        return response()->json(['data' => ['source' => route($this->mediaRoute($request), ['camera' => $camera], false)]]);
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
        $connection = Cache::get($this->connectionKey($request, $camera));
        abort_unless(is_array($connection), 404, 'Sambungkan semula kamera ini.');
        $validated = $request->validate(['resource' => ['nullable', 'string', 'max:16384']]);

        if ($connection['automatic'] ?? false) {
            $dss->token();
        }

        return $proxy->fetch($camera, $connection, $validated['resource'] ?? null, $this->mediaRoute($request));
    }

    private function saveConnection(Request $request, string $camera, string $url, bool $automatic): void
    {
        Cache::put($this->connectionKey($request, $camera), [
            'url' => Crypt::encryptString($url), 'nonce' => Str::random(32), 'automatic' => $automatic,
        ], now()->addHours(2));
    }

    private function connectionKey(Request $request, string $camera): string
    {
        $key = 'cctv.connection.'.$camera;

        return $request->routeIs('staff.cctv.*') ? $key.'.'.hash('sha256', $request->session()->getId()) : $key;
    }

    private function mediaRoute(Request $request): string
    {
        return $request->routeIs('staff.cctv.*') ? 'staff.cctv.media' : 'cctv.media';
    }
}
