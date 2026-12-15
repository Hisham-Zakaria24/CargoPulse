using System.Collections.Concurrent;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod()));
builder.Services.AddSingleton<ShipmentStore>();
var app = builder.Build();
app.UseCors();

string[] validStatuses = { "Booked", "InTransit", "Delayed", "Delivered" };

app.MapGet("/health", () => Results.Ok(new { status = "ok", service = "shipment-service" }));

app.MapGet("/api/shipments", (ShipmentStore store, string? status) =>
    Results.Ok(store.All().Where(s => status is null || s.Status == status).OrderByDescending(s => s.CreatedUtc)));

app.MapGet("/api/shipments/{id}", (string id, ShipmentStore store) =>
    store.Get(id) is { } s ? Results.Ok(s) : Results.NotFound(new { error = $"Shipment {id} not found" }));

app.MapPost("/api/shipments", (CreateShipment req, ShipmentStore store) =>
{
    if (string.IsNullOrWhiteSpace(req.Origin) || string.IsNullOrWhiteSpace(req.Destination))
        return Results.BadRequest(new { error = "Origin and destination are required" });
    if (req.WeightKg <= 0 || req.DistanceKm <= 0)
        return Results.BadRequest(new { error = "Weight and distance must be greater than zero" });

    var eta = req.EtaUtc ?? DateTime.UtcNow.AddDays(Math.Max(1, req.DistanceKm / 700));
    var created = store.Add(req.Origin.Trim(), req.Destination.Trim(), req.Carrier, req.WeightKg, req.DistanceKm, eta);
    return Results.Created($"/api/shipments/{created.Id}", created);
});

app.MapPatch("/api/shipments/{id}/status", (string id, UpdateStatus req, ShipmentStore store) =>
{
    if (!validStatuses.Contains(req.Status))
        return Results.BadRequest(new { error = $"Status must be one of: {string.Join(", ", validStatuses)}" });
    return store.SetStatus(id, req.Status) is { } s ? Results.Ok(s) : Results.NotFound(new { error = $"Shipment {id} not found" });
});

app.Run();

record CreateShipment(string Origin, string Destination, string Carrier, double WeightKg, double DistanceKm, DateTime? EtaUtc);
record UpdateStatus(string Status);

class Shipment
{
    public string Id { get; init; } = "";
    public string Origin { get; init; } = "";
    public string Destination { get; init; } = "";
    public string Carrier { get; init; } = "";
    public string Status { get; set; } = "Booked";
    public double WeightKg { get; init; }
    public double DistanceKm { get; init; }
    public DateTime EtaUtc { get; init; }
    public DateTime CreatedUtc { get; init; } = DateTime.UtcNow;
}

class ShipmentStore
{
    private readonly ConcurrentDictionary<string, Shipment> _items = new();
    private int _counter = 1000;

    public ShipmentStore()
    {
        Add("Rotterdam", "New York", "Maersk", 18200, 5900, DateTime.UtcNow.AddDays(6)).Status = "InTransit";
        Add("Shanghai", "Los Angeles", "MSC", 24500, 10400, DateTime.UtcNow.AddDays(-1)).Status = "Delayed";
        Add("Mumbai", "Dubai", "DHL Freight", 3100, 1930, DateTime.UtcNow.AddDays(2)).Status = "InTransit";
        Add("Hamburg", "Singapore", "MSC", 21000, 10300, DateTime.UtcNow.AddDays(14));
        Add("Chicago", "Dallas", "Local Haulage", 8800, 1290, DateTime.UtcNow.AddHours(10)).Status = "InTransit";
        Add("Busan", "Sydney", "Maersk", 12000, 8300, DateTime.UtcNow.AddDays(-4)).Status = "Delivered";
    }

    public Shipment Add(string origin, string dest, string carrier, double weight, double dist, DateTime eta)
    {
        var s = new Shipment
        {
            Id = $"CP-{Interlocked.Increment(ref _counter)}",
            Origin = origin, Destination = dest, Carrier = carrier,
            WeightKg = weight, DistanceKm = dist, EtaUtc = DateTime.SpecifyKind(eta, DateTimeKind.Utc)
        };
        _items[s.Id] = s;
        return s;
    }

    public IEnumerable<Shipment> All() => _items.Values;
    public Shipment? Get(string id) => _items.GetValueOrDefault(id);
    public Shipment? SetStatus(string id, string status)
    {
        if (!_items.TryGetValue(id, out var s)) return null;
        s.Status = status;
        return s;
    }
}
