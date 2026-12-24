<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveSmartCityIndicatorRequest extends FormRequest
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
            'domain' => ['present', 'nullable', Rule::in(array_keys(config('executive_indicators.smart-city.domains')))],
            'domain_confirmed' => ['required', 'boolean'],
            'domain_mapping_note' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'initiative_codes' => ['present', 'array', 'list', 'max:144'],
            'initiative_codes.*' => ['required', 'string', 'distinct', Rule::exists('smart_city_initiative_catalog', 'code')],
            'unresolved_codes' => ['present', 'array', 'list', 'max:30'],
            'unresolved_codes.*' => ['required', 'string', 'distinct', 'max:30', 'regex:/\A[A-Z0-9_-]+\z/'],
            'links' => ['present', 'array', 'list', 'max:30'],
            'links.*' => ['required', 'array:label,url,initiative_code,staff_only'],
            'links.*.label' => ['required', 'string', 'max:160'],
            'links.*.url' => ['required', 'url:http,https', 'max:2048'],
            'links.*.initiative_code' => ['present', 'nullable', 'string', Rule::in(is_array($this->input('initiative_codes')) ? $this->input('initiative_codes') : [])],
            'links.*.staff_only' => ['sometimes', 'boolean:strict'],
            'link_notes' => ['present', 'nullable', 'string', 'max:4000'],
        ];
    }
}
