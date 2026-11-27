<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

#[Signature('staff:create-demo-superadmin
    {--replace-email= : Rename an existing demo superadmin to the configured email}
    {--password-stdin : Read the password from standard input}')]
#[Description('Create or replace the configured demo superadmin')]
class CreateDemoSuperadmin extends Command
{
    public function handle(): int
    {
        $email = mb_strtolower(trim((string) config('demo.superadmin_email')));
        if (! app()->environment('demo') || Validator::make(['email' => $email], ['email' => ['required', 'email', 'max:254']])->fails()) {
            $this->error('Set APP_ENV=demo and configure a valid DEMO_SUPERADMIN_EMAIL.');

            return self::FAILURE;
        }

        $passwordFromStdin = $this->option('password-stdin');
        $password = $passwordFromStdin ? rtrim((string) fgets(STDIN), "\r\n") : Str::random(40);
        if (strlen($password) < 10 || strlen($password) > 72) {
            $this->error('Provide a password between 10 and 72 bytes.');

            return self::FAILURE;
        }

        $previousEmail = $this->option('replace-email');
        try {
            if (is_string($previousEmail)) {
                $replaced = $this->replaceAccount(mb_strtolower(trim($previousEmail)), $email, $password);
                if (! $replaced) {
                    $this->error('The existing demo superadmin account was not found.');

                    return self::FAILURE;
                }
            } else {
                User::query()->forceCreate([
                    'name' => 'Superadmin Demo MBDK',
                    'email' => $email,
                    'password' => $password,
                    'role' => 'superadmin',
                ]);
            }
        } catch (UniqueConstraintViolationException) {
            $this->error('The configured account already exists.');

            return self::FAILURE;
        }

        $this->line('Email: '.$email);
        if (! $passwordFromStdin) {
            $this->line('Password: '.$password);
        }

        return self::SUCCESS;
    }

    private function replaceAccount(string $previousEmail, string $email, string $password): bool
    {
        return DB::transaction(function () use ($previousEmail, $email, $password): bool {
            $user = User::where('email', $previousEmail)->where('role', 'superadmin')->first();
            if ($user === null) {
                return false;
            }

            $user->forceFill(['email' => $email, 'password' => $password, 'remember_token' => null])->saveOrFail();
            if (config('session.driver') === 'database') {
                DB::connection(config('session.connection'))->table(config('session.table'))
                    ->where('user_id', $user->getKey())->delete();
            }

            return true;
        });
    }
}
