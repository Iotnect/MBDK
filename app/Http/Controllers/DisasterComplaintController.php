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
    public function index(): JsonResponse
    {
        $complaints = DB::table('disaster_complaints')->join('users', 'users.id', '=', 'disaster_complaints.user_id')
            ->orderByDesc('disaster_complaints.id')
            ->simplePaginate(10, ['disaster_complaints.*', 'users.name as author']);

        return response()->json([
            'data' => array_map(fn (object $row): array => $this->complaint($row), $complaints->items()),
            'meta' => ['page' => $complaints->currentPage(), 'hasMore' => $complaints->hasMorePages()],
        ])->header('Cache-Control', 'private, no-store');
    }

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

        return response()->json(['data' => ['id' => $id, 'reference' => $this->reference($id)]], 201)
            ->header('Cache-Control', 'private, no-store');
    }

    private function reference(int $id): string
    {
        return sprintf('BCN-%06d', $id);
    }

    /** @return array<string, mixed> */
    private function complaint(object $row): array
    {
        return [
            ...json_decode(Crypt::decryptString($row->encrypted_payload), true, 8, JSON_THROW_ON_ERROR),
            'id' => $row->id,
            'reference' => $this->reference($row->id),
            'category' => $row->category,
            'severity' => $row->severity,
            'occurred_at' => Carbon::parse($row->occurred_at, 'UTC')->toIso8601ZuluString(),
            'created_at' => Carbon::parse($row->created_at, 'UTC')->toIso8601ZuluString(),
            'author' => $row->author,
        ];
    }
}
