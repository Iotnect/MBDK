<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class SavePopulationProfileRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user()?->can('record-executive-indicators') ?? false;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'year' => ['required', 'integer', 'min:2000', 'max:'.now('Asia/Kuala_Lumpur')->year],
            'residents' => ['required', 'integer', 'min:0'],
            'women' => ['required', 'integer', 'min:0'],
            'men' => ['required', 'integer', 'min:0'],
            'labour_participation' => ['required', 'numeric', 'between:0,100'],
            'employed' => ['required', 'integer', 'min:0'],
            'unemployed' => ['required', 'integer', 'min:0'],
            'area_km2' => ['required', 'numeric', 'gt:0'],
            'density' => ['required', 'integer', 'min:0'],
            'mukim_one' => ['required', 'string', 'max:80'],
            'mukim_two' => ['required', 'string', 'max:80'],
            'settlements' => ['required', 'string', 'max:500'],
            'source' => ['required', 'string', 'max:240'],
            'source_url' => ['required', 'url:http,https', 'max:500'],
        ];
    }
}
