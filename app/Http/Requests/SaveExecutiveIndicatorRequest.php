<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class SaveExecutiveIndicatorRequest extends FormRequest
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
        $program = $this->route('program');
        $catalog = config("executive_indicators.{$program}");
        $sector = $this->input('sector');
        $methods = is_string($sector) ? ($catalog['sectors'][$sector]['methods'] ?? []) : [];
        $common = [
            'year' => ['required', 'integer', 'min:2000', 'max:'.now('Asia/Kuala_Lumpur')->year],
            'source' => ['nullable', 'string', 'max:240'],
        ];

        return $common + match ($program) {
            'smart-city' => [
                'code' => ['required', 'string', 'max:30', 'regex:/\A[A-Z0-9][A-Z0-9_-]*\z/'],
                'name' => ['required', 'string', 'max:255'],
                'domain' => ['required', Rule::in(array_keys($catalog['domains']))],
                'status' => ['required', Rule::in(array_keys($catalog['statuses']))],
                'agency' => ['nullable', 'string', 'max:120'],
                'indicator_codes' => ['present', 'array', 'list', 'max:85'],
                'indicator_codes.*' => ['required', 'integer', 'distinct', Rule::in(array_keys($catalog['indicators']))],
            ],
            'safe-city' => [
                'area' => ['required', Rule::in(array_keys($catalog['areas']))],
                'category' => ['required', Rule::in(array_keys($catalog['categories']))],
                'cases' => ['required', 'integer', 'min:0', 'max:2147483647'],
            ],
            'low-carbon-city' => [
                'zone' => ['required', 'string', 'max:120'],
                'sector' => ['required', Rule::in(array_keys($catalog['sectors']))],
                'method' => ['required', Rule::in(array_keys($methods))],
                'activity_value' => ['nullable', 'required_without:carbon_tonnes', 'numeric', 'min:0', 'max:999999999999.999', 'decimal:0,3'],
                'carbon_tonnes' => ['nullable', 'required_without:activity_value', 'numeric', 'min:0', 'max:999999999999.999', 'decimal:0,3'],
            ],
        };
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('code'))) {
            $this->merge(['code' => Str::upper(str_replace(' ', '', Str::squish($this->input('code'))))]);
        }

        if (is_string($this->input('zone'))) {
            $this->merge(['zone' => Str::squish($this->input('zone'))]);
        }
    }
}
