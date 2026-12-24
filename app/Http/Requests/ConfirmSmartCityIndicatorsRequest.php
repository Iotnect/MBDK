<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ConfirmSmartCityIndicatorsRequest extends FormRequest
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
            'confirmed' => ['required', 'boolean:strict'],
            'codes' => ['required', 'array', 'list', 'max:85'],
            'codes.*' => ['required', 'integer', 'distinct', Rule::exists('smart_city_indicator_catalog', 'code')->whereNotNull('domain')],
        ];
    }
}
