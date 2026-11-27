<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

#[Signature('staff:create-local {email : Local test email ending in .test}')]
#[Description('Create a management test account in the local development environment')]
class CreateLocalStaff extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $email = mb_strtolower(trim((string) $this->argument('email')));
        if (! app()->environment('local') || Validator::make(['email' => $email], ['email' => ['required', 'email', 'ends_with:.test']])->fails()) {
            $this->error('This command requires APP_ENV=local and a .test email address.');

            return self::FAILURE;
        }
        if (User::where('email', $email)->exists()) {
            $this->error('Account already exists. No changes made.');

            return self::FAILURE;
        }
        $password = Str::random(24);
        $user = new User;
        $user->name = 'Pengurusan Ujian Tempatan';
        $user->email = $email;
        $user->password = $password;
        $user->role = 'management';
        $user->email_verified_at = now();
        $user->save();
        $this->line('Email: '.$email);
        $this->line('Password: '.$password);
        $this->info('Local account created. Sign in using the normal MFA flow.');

        return self::SUCCESS;
    }
}
