<?php

namespace App\Http\Controllers;

use App\Http\Requests\SaveDisasterComplaintRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

class DisasterComplaintController extends Controller
{
    public function store(SaveDisasterComplaintRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $payload = Arr::except($validated, ['category', 'severity', 'occurred_at']);
        $id = DB::table('disaster_complaints')->insertGetId([
            'user_id' => $request->user()->getKey(),
            'category' => $validated['category'],
            'severity' => $validated['severity'] ?? null,
            'occurred_at' => Carbon::createFromFormat('Y-m-d\TH:i', $validated['occurred_at'], 'Asia/Kuala_Lumpur')->utc(),
            'encrypted_payload' => Crypt::encryptString(json_encode($payload, JSON_THROW_ON_ERROR)),
            'created_at' => now(),
        ]);

        return response()->json(['data' => ['id' => $id, 'reference' => sprintf('BCN-%06d', $id)]], 201)
            ->header('Cache-Control', 'private, no-store');
    }
}
