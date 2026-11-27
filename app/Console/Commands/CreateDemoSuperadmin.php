<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

#[Signature('staff:create-demo-superadmin')]
#[Description('Create the configured demo superadmin and print its initial password')]
class CreateDemoSuperadmin extends Command
{
    public function handle(): int
    {
        $email = mb_strtolower(trim((string) config('demo.superadmin_email')));
        if (! app()->environment('demo') || Validator::make(['email' => $email], ['email' => ['required', 'email', 'max:254']])->fails()) {
            $this->error('Set APP_ENV=demo and configure a valid DEMO_SUPERADMIN_EMAIL.');

            return self::FAILURE;
        }

        $password = Str::random(40);
        try {
            User::query()->forceCreate([
                'name' => 'Superadmin Demo MBDK',
                'email' => $email,
                'password' => $password,
                'role' => 'superadmin',
            ]);
        } catch (UniqueConstraintViolationException) {
            $this->error('The configured account already exists.');

            return self::FAILURE;
        }

        $this->line('Email: '.$email);
        $this->line('Password: '.$password);

        return self::SUCCESS;
    }
}
