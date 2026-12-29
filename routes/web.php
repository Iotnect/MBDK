<?php

use App\Http\Controllers\CctvController;
use App\Http\Controllers\DashboardSourceController;
use App\Http\Controllers\DisasterComplaintController;
use App\Http\Controllers\EisDashboardController;
use App\Http\Controllers\ExecutiveIndicatorController;
use App\Http\Controllers\FinancialEntryController;
use App\Http\Controllers\GazettedParkingController;
use App\Http\Controllers\GisLayerController;
use App\Http\Controllers\PopulationProfileController;
use App\Http\Controllers\PortalFormController;
use App\Http\Controllers\SkbDashboardController;
use App\Http\Controllers\SmartCityCatalogController;
use App\Http\Controllers\StaffSessionController;
use App\Http\Controllers\StreetLightController;
use App\Http\Middleware\EnsureCctvAccess;
use App\Http\Middleware\EnsureStaffSession;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;

Route::get('/', function () {
    return view('welcome');
});

Route::prefix('api/v1/cctv')->name('cctv.')->middleware(EnsureCctvAccess::class)
    ->withoutMiddleware([StartSession::class, ShareErrorsFromSession::class, PreventRequestForgery::class])
    ->group(function (): void {
        Route::get('/', [CctvController::class, 'index'])->name('index');
        Route::post('/{camera}', [CctvController::class, 'store'])->name('store');
        Route::post('/{camera}/connect', [CctvController::class, 'connect'])->name('connect');
        Route::delete('/{camera}', [CctvController::class, 'destroy'])->name('destroy');
        Route::get('/{camera}/media', [CctvController::class, 'media'])->name('media');
    });

Route::prefix('api/v1/staff/cctv')->name('staff.cctv.')
    ->middleware([EnsureStaffSession::class, EnsureCctvAccess::class.':staff'])
    ->group(function (): void {
        Route::get('/', [CctvController::class, 'index'])->name('index');
        Route::post('/{camera}/connect', [CctvController::class, 'connect'])->name('connect');
        Route::get('/{camera}/media', [CctvController::class, 'media'])->name('media');
    });

Route::prefix('api/v1/auth')->name('auth.')->group(function (): void {
    Route::get('/session', [StaffSessionController::class, 'show'])->middleware('throttle:staff-session-read')->name('session.show');
    Route::post('/session', [StaffSessionController::class, 'store'])->middleware('throttle:staff-login')->block(10, 5)->name('session.store');
    Route::post('/verify', [StaffSessionController::class, 'verify'])->middleware('throttle:staff-verify')->block(10, 5)->name('session.verify');
    Route::delete('/session', [StaffSessionController::class, 'destroy'])->middleware('throttle:staff-logout')->block(10, 5)->name('session.destroy');
});

Route::get('api/v1/eis/dashboard', EisDashboardController::class)
    ->middleware(['auth', EnsureStaffSession::class, 'can:view-eis', 'throttle:eis-read'])->name('eis.dashboard');
Route::post('api/v1/eis/refresh', [EisDashboardController::class, 'refresh'])
    ->middleware(['auth', EnsureStaffSession::class, 'can:view-eis', 'throttle:eis-refresh'])->name('eis.refresh');

Route::get('api/v1/skb/{dataset}', SkbDashboardController::class)
    ->where('dataset', '[a-z-]+')->middleware(['auth', EnsureStaffSession::class, 'can:view-skb', 'throttle:skb-read'])->name('skb.dataset');

Route::prefix('api/v1/public/monitoring')->name('public.monitoring.')
    ->middleware('throttle:30,1')
    ->withoutMiddleware([StartSession::class, ShareErrorsFromSession::class, PreventRequestForgery::class])
    ->group(function (): void {
        Route::get('/traffic', [DashboardSourceController::class, 'traffic'])->name('traffic');
        Route::get('/flood-cameras', [DashboardSourceController::class, 'floodCameras'])->name('flood-cameras');
        Route::get('/air-quality', [DashboardSourceController::class, 'airQuality'])->name('air-quality');
    });

Route::prefix('api/v1/dashboard')->name('dashboard.')
    ->middleware(['auth', EnsureStaffSession::class, 'throttle:dashboard-source-read'])
    ->group(function (): void {
        Route::get('/weather', [DashboardSourceController::class, 'weather'])->name('weather');
        Route::get('/gis', [DashboardSourceController::class, 'gis'])->name('gis');
        Route::get('/gis-features/{layer}', [GisLayerController::class, 'features'])
            ->whereIn('layer', ['district', 'council', 'signals', 'flood-hotspots', 'cctv'])->name('gis-features');
        Route::get('/traffic', [DashboardSourceController::class, 'traffic'])->name('traffic');
        Route::get('/flood-cameras', [DashboardSourceController::class, 'floodCameras'])->name('flood-cameras');
        Route::get('/air-quality', [DashboardSourceController::class, 'airQuality'])->name('air-quality');
        Route::get('/street-lights', StreetLightController::class)->name('street-lights');
        Route::get('/parking-warta', [GazettedParkingController::class, 'index'])->name('parking-warta.index');
        Route::get('/parking-warta/summary', [GazettedParkingController::class, 'summary'])->name('parking-warta.summary');
    });

Route::prefix('api/v1/dashboard')->name('dashboard.')
    ->middleware(['auth', EnsureStaffSession::class, 'throttle:gis-layer-read'])
    ->group(function (): void {
        Route::get('/gis-facilities/{category}', [GisLayerController::class, 'facilities'])
            ->where('category', '[a-z0-9-]+')->name('gis-facilities');
        Route::get('/gis-zoning', [GisLayerController::class, 'zoningLegend'])->name('gis-zoning.legend');
        Route::get('/gis-zoning/{zoom}/{x}/{y}', [GisLayerController::class, 'zoningTile'])
            ->where(['zoom' => '[0-9]{1,2}', 'x' => '[0-9]{1,5}', 'y' => '[0-9]{1,5}'])->name('gis-zoning.tile');
        Route::get('/gis-tiles/{layer}/{x}/{y}', [GisLayerController::class, 'tile'])
            ->whereIn('layer', ['lots'])->where(['x' => '[0-9]{1,5}', 'y' => '[0-9]{1,5}'])->name('gis-tiles');
    });

Route::get('api/v1/finance/entries', [FinancialEntryController::class, 'index'])
    ->middleware(['auth', EnsureStaffSession::class, 'can:view-skb', 'throttle:finance-read'])->name('finance.entries.index');
Route::post('api/v1/finance/entries', [FinancialEntryController::class, 'store'])
    ->middleware(['auth', EnsureStaffSession::class, 'can:write-finance', 'throttle:finance-write'])->name('finance.entries.store');

Route::get('api/v1/disaster-complaints', [DisasterComplaintController::class, 'index'])
    ->middleware(['auth', EnsureStaffSession::class, 'can:record-disaster-complaints', 'throttle:disaster-complaints-read'])->name('disaster-complaints.index');
Route::post('api/v1/disaster-complaints', [DisasterComplaintController::class, 'store'])
    ->middleware(['auth', EnsureStaffSession::class, 'can:record-disaster-complaints', 'throttle:disaster-complaints-write'])->name('disaster-complaints.store');

Route::prefix('api/v1/executive-indicators')->name('executive-indicators.')
    ->middleware(['auth', EnsureStaffSession::class])
    ->where(['program' => 'smart-city|safe-city|low-carbon-city'])
    ->group(function (): void {
        Route::get('/{program}', [ExecutiveIndicatorController::class, 'index'])
            ->middleware('throttle:executive-indicators-read')->name('index');
        Route::put('/{program}', [ExecutiveIndicatorController::class, 'update'])
            ->middleware('throttle:executive-indicators-write')->name('update');
    });

Route::get('api/v1/smart-city/catalog', [SmartCityCatalogController::class, 'index'])
    ->middleware('throttle:executive-indicators-read')
    ->withoutMiddleware([StartSession::class, ShareErrorsFromSession::class, PreventRequestForgery::class])
    ->name('smart-city.catalog.index');
Route::put('api/v1/smart-city/indicators/{indicator}', [SmartCityCatalogController::class, 'update'])
    ->whereNumber('indicator')
    ->middleware(['auth', EnsureStaffSession::class, 'throttle:executive-indicators-write'])
    ->name('smart-city.indicators.update');
Route::patch('api/v1/smart-city/indicators/confirmation', [SmartCityCatalogController::class, 'confirm'])
    ->middleware(['auth', EnsureStaffSession::class, 'throttle:executive-indicators-write'])
    ->name('smart-city.indicators.confirm');

Route::get('api/v1/population-profiles', [PopulationProfileController::class, 'index'])
    ->middleware('throttle:executive-indicators-read')->name('population-profiles.index');
Route::put('api/v1/population-profiles', [PopulationProfileController::class, 'update'])
    ->middleware(['auth', EnsureStaffSession::class, 'throttle:executive-indicators-write'])->name('population-profiles.update');
Route::get('api/v1/district-population-years', [PopulationProfileController::class, 'districtIndex'])
    ->middleware('throttle:executive-indicators-read')->name('district-population-years.index');
Route::put('api/v1/district-population-years', [PopulationProfileController::class, 'updateDistrict'])
    ->middleware(['auth', EnsureStaffSession::class, 'throttle:executive-indicators-write'])->name('district-population-years.update');

Route::get('api/v1/portal-forms/{module}', PortalFormController::class)
    ->whereIn('module', ['smart-city', 'parking-warta'])
    ->middleware(['auth', EnsureStaffSession::class, 'can:access-staff'])->name('portal-forms.show');

Route::post('api/v1/portal-forms/smart-city/open', [PortalFormController::class, 'open'])
    ->middleware(['auth', EnsureStaffSession::class, 'can:access-staff', 'throttle:5,1'])->name('portal-forms.open');
