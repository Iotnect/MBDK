<?php

namespace App\Console\Commands;

use App\Services\SmartCityCatalog;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;

#[Signature('smart-city:export-snapshot')]
#[Description('Export the Smart City catalog shown on the portal when the API is unavailable')]
class ExportSmartCitySnapshot extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(SmartCityCatalog $catalog): int
    {
        File::put(base_path('frontend/public/smart-city-catalog.json'), json_encode(
            $catalog->snapshot(), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR,
        )."\n");
        $this->info('Snapshot exported to frontend/public/smart-city-catalog.json.');

        return self::SUCCESS;
    }
}
