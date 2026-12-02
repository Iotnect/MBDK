<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class PortalFormController extends Controller
{
    public function __invoke(string $module): JsonResponse
    {
        $links = ['form' => config('services.portal_forms.'.$module)];
        if ($module === 'smart-city') {
            $links += array_map(fn ($url): bool => filled($url), config('services.smart_city'));
        }

        return response()->json(['data' => $links])->header('Cache-Control', 'private, no-store');
    }

    public function open(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:254'],
            'password' => ['required', 'string', 'max:255'],
            'portal' => ['required', 'in:workbook,carbon,safe'],
        ]);
        $user = $request->user();
        if (mb_strtolower($validated['email']) !== mb_strtolower($user->email)
            || ! Hash::check($validated['password'], $user->password)) {
            throw ValidationException::withMessages(['password' => 'Nama pengguna atau kata laluan tidak sah.']);
        }
        $url = config('services.smart_city.'.$validated['portal']);
        abort_unless(filled($url), 503, 'Pautan portal belum tersedia.');

        return response()->json(['url' => $url])->header('Cache-Control', 'private, no-store');
    }
}
