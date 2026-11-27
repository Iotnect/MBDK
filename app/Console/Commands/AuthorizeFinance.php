<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('finance:authorize {user : Staff user ID} {--revoke : Remove finance access}')]
#[Description('Grant or revoke financial access for a designated enforcement officer')]
class AuthorizeFinance extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $user = User::find($this->argument('user'));
        if ($user === null || $user->role !== 'enforcement') {
            $this->error('Select an existing enforcement officer.');

            return self::FAILURE;
        }
        $user->can_access_finance = ! $this->option('revoke');
        $user->save();
        $this->info($this->option('revoke') ? 'Financial access revoked.' : 'Financial access granted.');

        return self::SUCCESS;
    }
}
