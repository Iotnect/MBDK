<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;

class PortalFormController extends Controller
{
    public function __invoke(string $module): JsonResponse
    {
        $links = ['form' => config('services.portal_forms.'.$module)];
        if ($module === 'smart-city') {
            $links += config('services.smart_city');
        }

        return response()->json(['data' => $links])->header('Cache-Control', 'private, no-store');
    }
}
