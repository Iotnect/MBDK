<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class FinancialEntryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate(['dateto' => ['required', 'date_format:Y-m-d', 'after_or_equal:2000-01-01', 'before_or_equal:'.now('Asia/Kuala_Lumpur')->toDateString()]]);
        $date = $validated['dateto'];
        $query = DB::table('financial_entries')->join('users', 'users.id', '=', 'financial_entries.user_id')
            ->whereBetween('report_date', [substr($date, 0, 4).'-01-01', $date]);
        $entries = [];
        foreach (['tax', 'non_tax', 'operating', 'development', 'compound'] as $category) {
            $row = (clone $query)->where('category', $category)->orderByDesc('report_date')->orderByDesc('financial_entries.id')
                ->first(['financial_entries.*', 'users.name as author']);
            if ($row !== null) {
                $entries[] = $this->entry($row);
            }
        }
        $recent = (clone $query)->orderByDesc('financial_entries.id')->limit(20)->get(['financial_entries.*', 'users.name as author'])
            ->map(fn (object $row): array => $this->entry($row))->all();

        return response()->json(['data' => $entries, 'recent' => $recent])->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'report_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:2000-01-01', 'before_or_equal:'.now('Asia/Kuala_Lumpur')->toDateString()],
            'category' => ['required', Rule::in(['tax', 'non_tax', 'operating', 'development', 'compound'])],
            'estimate' => ['required', 'numeric', 'min:0', 'max:999999999999.99', 'decimal:0,2'],
            'actual' => ['required', 'numeric', 'min:0', 'max:999999999999.99', 'decimal:0,2'],
            'source' => ['required', 'string', 'max:500'],
        ]);
        $payload = [
            'estimate' => number_format((float) $validated['estimate'], 2, '.', ''),
            'actual' => number_format((float) $validated['actual'], 2, '.', ''),
            'source' => $validated['source'],
        ];
        $id = DB::table('financial_entries')->insertGetId([
            'user_id' => $request->user()->getKey(), 'report_date' => $validated['report_date'],
            'category' => $validated['category'], 'encrypted_payload' => Crypt::encryptString(json_encode($payload, JSON_THROW_ON_ERROR)),
            'created_at' => now(),
        ]);

        return response()->json(['data' => ['id' => $id, 'message' => 'Rekod kewangan disimpan.']], 201)->header('Cache-Control', 'private, no-store');
    }

    /** @return array{id: int, report_date: string, category: string, estimate: string, actual: string, source: string, author: string, created_at: string} */
    private function entry(object $row): array
    {
        $payload = json_decode(Crypt::decryptString($row->encrypted_payload), true, 8, JSON_THROW_ON_ERROR);

        return ['id' => $row->id, 'report_date' => $row->report_date, 'category' => $row->category,
            'estimate' => $payload['estimate'], 'actual' => $payload['actual'], 'source' => $payload['source'],
            'author' => $row->author, 'created_at' => $row->created_at];
    }
}
