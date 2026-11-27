<?php

namespace App\Console\Commands;

use App\Services\EisSnapshot;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

#[Signature('eis:sync {year? : Reporting year} {--details : Include act and offence breakdowns}')]
#[Description('Pull eKompaun aggregates into a private encrypted snapshot')]
class SyncEis extends Command
{
    public function handle(EisSnapshot $snapshots): int
    {
        $year = $this->argument('year') ?? now('Asia/Kuala_Lumpur')->year;
        if (! preg_match('/^\d{4}$/', (string) $year) || (int) $year < 2000 || (int) $year > now('Asia/Kuala_Lumpur')->year) {
            $this->error('Year must be between 2000 and the current Malaysian year.');

            return self::FAILURE;
        }

        try {
            $snapshot = $snapshots->sync((int) $year, (bool) $this->option('details'));
        } catch (Throwable $exception) {
            Log::warning('EIS sync failed; previous snapshot retained.', ['year' => (int) $year, 'failure_type' => $exception::class]);
            if ($exception::class === RuntimeException::class && str_starts_with($exception->getMessage(), 'EIS ')) {
                $this->error($exception->getMessage());
            }
            $this->error('EIS sync failed. Check configuration and provider availability. Previous snapshot retained.');

            return self::FAILURE;
        }

        $this->info('EIS '.$year.' synced: '.count($snapshot['issued']).' issued rows, '.count($snapshot['paid']).' payment rows.');

        return self::SUCCESS;
    }
}
