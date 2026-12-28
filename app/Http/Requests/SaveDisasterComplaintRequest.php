<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveDisasterComplaintRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user()?->can('record-disaster-complaints') ?? false;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'category' => ['required', Rule::in(['flood', 'landslide', 'storm', 'fire', 'fallen_tree', 'pollution', 'other'])],
            'severity' => ['nullable', Rule::in(['low', 'medium', 'high', 'critical'])],
            'occurred_at' => ['required', 'date_format:Y-m-d\TH:i', 'after_or_equal:2000-01-01T00:00', 'before_or_equal:'.now('Asia/Kuala_Lumpur')->format('Y-m-d\TH:i')],
            'location' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string', 'max:3000'],
            'victims' => ['nullable', 'integer', 'between:0,1000000'],
            'assistance' => ['nullable', 'string', 'max:500'],
            'complainant_name' => ['nullable', 'string', 'max:120'],
            'complainant_phone' => ['nullable', 'string', 'max:20', 'regex:/^\+?[0-9][0-9 \-]{6,}$/'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'required' => 'Sila lengkapkan :attribute.',
            'occurred_at.before_or_equal' => 'Tarikh dan masa kejadian tidak boleh melebihi masa sekarang.',
            'complainant_phone.regex' => 'Nombor telefon tidak sah. Contoh: 012-345 6789.',
            'max.string' => 'Ruangan :attribute melebihi had :max aksara.',
        ];
    }

    /** @return array<string, string> */
    public function attributes(): array
    {
        return [
            'category' => 'jenis bencana',
            'severity' => 'tahap keterukan',
            'occurred_at' => 'tarikh dan masa kejadian',
            'location' => 'lokasi kejadian',
            'description' => 'keterangan kejadian',
            'victims' => 'anggaran mangsa terjejas',
            'assistance' => 'bantuan diperlukan',
            'complainant_name' => 'nama pengadu',
            'complainant_phone' => 'nombor telefon',
            'notes' => 'maklumat tambahan',
        ];
    }
}
