<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class SaveDistrictPopulationYearRequest extends FormRequest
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
            'women' => ['nullable', 'integer', 'min:0'],
            'men' => ['nullable', 'integer', 'min:0'],
            'density' => ['required', 'integer', 'min:0'],
            'median_household_income' => ['required', 'numeric', 'min:0'],
            'mean_household_income' => ['required', 'numeric', 'min:0'],
            'age_0_14' => ['nullable', 'integer', 'min:0'],
            'age_15_64' => ['nullable', 'integer', 'min:0'],
            'age_65_plus' => ['nullable', 'integer', 'min:0'],
            'ethnic_malay' => ['nullable', 'integer', 'min:0'],
            'ethnic_other_bumiputera' => ['nullable', 'integer', 'min:0'],
            'ethnic_chinese' => ['nullable', 'integer', 'min:0'],
            'ethnic_indian' => ['nullable', 'integer', 'min:0'],
            'ethnic_other_citizen' => ['nullable', 'integer', 'min:0'],
            'non_citizen' => ['nullable', 'integer', 'min:0'],
            'ethnicity_source_url' => ['nullable', 'url:http,https', 'max:500'],
            'poverty_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'poverty_source_url' => ['nullable', 'url:http,https', 'max:500'],
            'source_url' => ['required', 'url:http,https', 'max:500'],
        ];
    }
}
