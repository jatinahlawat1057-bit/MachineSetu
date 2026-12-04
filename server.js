const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const dotenv = require("dotenv");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

dotenv.config();

const app = express();

const PORT = process.env.PORT || 3000;

const BASE_DIR = __dirname;
const PUBLIC_DIR = path.join(BASE_DIR, "public");
const DATA_DIR = path.join(BASE_DIR, "data");
const LISTINGS_FILE = path.join(DATA_DIR, "listings.json");

/* =====================================
   SUPABASE CONFIGURATION
===================================== */

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error(
        "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."
    );
}

const supabase = createClient(
    supabaseUrl,
    supabaseServiceKey,
    {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        }
    }
);

const allowedCategories = [
    "construction",
    "handling",
    "industrial"
];

const allowedStatuses = [
    "pending",
    "active",
    "inactive",
    "rejected"
];

const adminSessions = new Map();

app.disable("x-powered-by");

/* =====================================
   SECURITY
===================================== */

app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'"],
                imgSrc: ["'self'", "data:", "https:"],
                connectSrc: ["'self'"],
                objectSrc: ["'none'"],
                baseUri: ["'self'"],
                formAction: ["'self'"],
                frameAncestors: ["'none'"]
            }
        }
    })
);

app.use(
    express.json({
        limit: "20kb"
    })
);

app.use(
    express.urlencoded({
        extended: false,
        limit: "20kb"
    })
);

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        error: "Too many requests. Please try again later."
    }
});

const listingLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        error: "Too many listing submissions. Please try again later."
    }
});

const ownerLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        error: "Too many owner requests. Please try again later."
    }
});

const adminLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        error: "Too many login attempts. Try again later."
    }
});

app.use("/api", apiLimiter);

/* =====================================
   CUSTOMER: GOOGLE SIGN-IN / SIGN-UP
===================================== */
app.post("/api/auth/google", async (req, res, next) => {
    try {
        const idToken = typeof req.body?.idToken === "string" ? req.body.idToken : "";
        if (!idToken || idToken.length > 10000) {
            return res.status(400).json({ success: false, error: "A valid Google ID token is required." });
        }

        // Supabase Auth verifies the Google ID token against the configured Google provider.
        const { data, error } = await supabase.auth.signInWithIdToken({
            provider: "google",
            token: idToken
        });
        if (error || !data?.session || !data?.user) {
            console.error("Google sign-in rejected:", error?.message || "No session returned");
            return res.status(401).json({ success: false, error: "Google sign-in could not be verified. Check that Google provider is enabled in Supabase." });
        }

        return res.json({
            success: true,
            session: {
                accessToken: data.session.access_token,
                refreshToken: data.session.refresh_token,
                expiresAt: data.session.expires_at
            },
            user: {
                id: data.user.id,
                email: data.user.email,
                name: data.user.user_metadata?.full_name || data.user.user_metadata?.name || data.user.email,
                avatar: data.user.user_metadata?.avatar_url || data.user.user_metadata?.picture || null
            }
        });
    } catch (error) {
        next(error);
    }
});

app.post("/api/auth/refresh", async (req, res, next) => {
    try {
        const refreshToken = typeof req.body?.refreshToken === "string" ? req.body.refreshToken : "";
        if (!refreshToken || refreshToken.length > 4096) {
            return res.status(400).json({ success: false, error: "A valid refresh token is required." });
        }

        const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
        if (error || !data?.session || !data?.user) {
            return res.status(401).json({ success: false, error: "Your session expired. Please sign in with Google again." });
        }

        return res.json({
            success: true,
            session: {
                accessToken: data.session.access_token,
                refreshToken: data.session.refresh_token,
                expiresAt: data.session.expires_at
            },
            user: {
                id: data.user.id,
                email: data.user.email,
                name: data.user.user_metadata?.full_name || data.user.user_metadata?.name || data.user.email,
                avatar: data.user.user_metadata?.avatar_url || data.user.user_metadata?.picture || null
            }
        });
    } catch (error) {
        next(error);
    }
});

/* =====================================
   SUPABASE DATABASE
===================================== */

async function initializeDatabase() {
    const { error } = await supabase
        .from("machines")
        .select("id")
        .limit(1);

    if (error) {
        throw new Error(
            "Supabase connection failed: " + error.message
        );
    }

    console.log("Supabase database connected.");
}

/* =====================================
   DATABASE ROW TO LISTING
===================================== */

function databaseRowToListing(row) {
    return {
        id: row.id,

        title: row.title,
        category: row.category,
        location: row.location,
        price: Number(row.price),

        rateType: row.rate_type,

        description: row.description || "",
        model: row.model || "",
        operator: row.operator || "On request",
        transport: row.transport || "On request",

        imageUrl: row.image_url || "",

        ownerName: row.owner_name,
        ownerPhone: row.owner_phone,
        ownerUserId: row.owner_user_id || null,

        ownerManageTokenHash:
            row.owner_manage_token_hash || null,

        status: row.status,

        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

/* =====================================
   LISTING TO DATABASE ROW
===================================== */

function listingToDatabaseRow(listing) {
    return {
        id: listing.id,

        title: listing.title,
        category: listing.category,
        location: listing.location,
        price: Number(listing.price || 0),

        rate_type: listing.rateType || "day",

        description: listing.description || "",
        model: listing.model || "",
        operator: listing.operator || "On request",
        transport: listing.transport || "On request",

        image_url: listing.imageUrl || "",

        owner_name: listing.ownerName,
        owner_phone: listing.ownerPhone,
        owner_user_id: listing.ownerUserId || null,

        owner_manage_token_hash:
            listing.ownerManageTokenHash || null,

        status: listing.status,

        created_at:
            listing.createdAt || new Date().toISOString(),

        updated_at:
            listing.updatedAt || new Date().toISOString()
    };
}

/* =====================================
   READ LISTINGS
===================================== */

async function readListings() {
    const { data, error } = await supabase
        .from("machines")
        .select("*");

    if (error) {
        throw new Error(
            "Failed to read listings: " + error.message
        );
    }

    if (!Array.isArray(data)) {
        throw new Error(
            "Invalid listings response from Supabase."
        );
    }

    return data.map(databaseRowToListing);
}

/* =====================================
   SAVE LISTINGS
===================================== */

async function saveListings(listings) {
    if (!Array.isArray(listings)) {
        throw new Error(
            "Listings must be an array."
        );
    }

    const rows = listings.map(
        listingToDatabaseRow
    );

    const { error } = await supabase
        .from("machines")
        .upsert(rows, { onConflict: "id" });

    if (error) {
        throw new Error(
            "Failed to save listings: " + error.message
        );
    }
}

/* =====================================
   HELPERS
===================================== */

function cleanText(value, maxLength = 200) {
    if (typeof value !== "string") {
        return "";
    }

    return value
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, maxLength);
}

function normalizePhone(value) {
    if (typeof value !== "string") {
        return null;
    }

    let digits = value.replace(/\D/g, "");

    if (
        digits.length === 12 &&
        digits.startsWith("91")
    ) {
        digits = digits.slice(2);
    }

    if (!/^[6-9][0-9]{9}$/.test(digits)) {
        return null;
    }

    return "91" + digits;
}

function safeImageUrl(value) {
    if (!value) {
        return "";
    }

    if (typeof value !== "string") {
        return null;
    }

    try {
        const url = new URL(value);

        if (
            url.protocol !== "https:" &&
            url.protocol !== "http:"
        ) {
            return null;
        }

        return url.toString();

    } catch {
        return null;
    }
}

function safePasswordCompare(input, expected) {
    const inputHash = crypto
        .createHash("sha256")
        .update(String(input))
        .digest();

    const expectedHash = crypto
        .createHash("sha256")
        .update(String(expected))
        .digest();

    return crypto.timingSafeEqual(
        inputHash,
        expectedHash
    );
}

function createAdminToken() {
    return crypto.randomBytes(32).toString("hex");
}

/* =====================================
   OWNER TOKEN HELPERS
===================================== */

function createOwnerToken() {
    return crypto.randomBytes(32).toString("hex");
}

function hashOwnerToken(token) {
    return crypto
        .createHash("sha256")
        .update(String(token))
        .digest("hex");
}

function safeTokenCompare(inputHash, storedHash) {
    if (
        typeof inputHash !== "string" ||
        typeof storedHash !== "string"
    ) {
        return false;
    }

    const inputBuffer = Buffer.from(
        inputHash,
        "hex"
    );

    const storedBuffer = Buffer.from(
        storedHash,
        "hex"
    );

    if (
        inputBuffer.length !== storedBuffer.length ||
        inputBuffer.length !== 32
    ) {
        return false;
    }

    return crypto.timingSafeEqual(
        inputBuffer,
        storedBuffer
    );
}

function removeOwnerSecret(listing) {
    const safeListing = {
        ...listing
    };

    delete safeListing.ownerManageTokenHash;
    delete safeListing.ownerUserId;

    return safeListing;
}

/* =====================================
   ADMIN AUTHENTICATION
===================================== */

function requireAdmin(req, res, next) {
    const authorization =
        req.headers.authorization || "";

    const token = authorization.startsWith("Bearer ")
        ? authorization.slice(7)
        : "";

    if (!token) {
        return res.status(401).json({
            error: "Admin login required."
        });
    }

    const session = adminSessions.get(token);

    if (
        !session ||
        session.expiresAt < Date.now()
    ) {
        adminSessions.delete(token);

        return res.status(401).json({
            error: "Admin session expired. Please login again."
        });
    }

    next();
}

/* =====================================
   OWNER AUTHENTICATION
===================================== */

async function requireUser(req, res, next) {
    try {
        const authorization = req.headers.authorization || "";
        const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
        if (!token || token.length < 100) return res.status(401).json({ success: false, error: "Please sign in with Google to continue." });
        const { data, error } = await supabase.auth.getUser(token);
        if (error || !data?.user?.id) return res.status(401).json({ success: false, error: "Your session is invalid. Please sign in again." });
        req.authUser = data.user;
        next();
    } catch (error) { next(error); }
}

async function requireListingOwner(
    req,
    res,
    next
) {
    try {
        const listingId = cleanText(
            req.params.id,
            100
        );

        const authorization =
            req.headers.authorization || "";

        const token = authorization.startsWith("Bearer ")
            ? authorization.slice(7)
            : "";

        if (!token || token.length !== 64) {
            return res.status(401).json({
                error: "Owner management key is required."
            });
        }

        const listings = await readListings();

        const listing = listings.find(
            item => item.id === listingId
        );

        if (!listing) {
            return res.status(404).json({
                error: "Listing not found."
            });
        }

        if (!listing.ownerManageTokenHash) {
            return res.status(403).json({
                error: "Owner management is not available for this older listing."
            });
        }

        const tokenHash = hashOwnerToken(token);

        const validToken = safeTokenCompare(
            tokenHash,
            listing.ownerManageTokenHash
        );

        if (!validToken) {
            return res.status(403).json({
                error: "Invalid owner management key."
            });
        }

        req.ownerListing = listing;
        req.ownerListings = listings;
        req.ownerToken = token;

        next();

    } catch (error) {
        next(error);
    }
}

/* =====================================
   STATUS
===================================== */

app.get("/api/status", (req, res) => {
    res.json({
        success: true,
        company: "MachineSetu",
        product: "Industrial Machinery Rental Marketplace",
        version: "1.1.0",
        status: "running",
        ownerManagement: true
    });
});

/* =====================================
   GET APPROVED MACHINES
===================================== */

app.get(
    "/api/machines",
    async (req, res, next) => {
        try {
            const listings = await readListings();

            let machines = listings.filter(
                item => item.status === "active"
            );

            const query = cleanText(
                req.query.q || "",
                100
            ).toLowerCase();

            const category = cleanText(
                req.query.category || "",
                50
            ).toLowerCase();

            const location = cleanText(
                req.query.location || "",
                100
            ).toLowerCase();

            if (query) {
                machines = machines.filter(machine => {
                    const searchable = [
                        machine.title,
                        machine.model,
                        machine.description,
                        machine.location,
                        machine.category
                    ].join(" ").toLowerCase();

                    return searchable.includes(query);
                });
            }

            if (
                category &&
                allowedCategories.includes(category)
            ) {
                machines = machines.filter(
                    machine => machine.category === category
                );
            }

            if (location) {
                machines = machines.filter(
                    machine => machine.location
                        .toLowerCase()
                        .includes(location)
                );
            }

            machines.sort((a, b) => {
                return new Date(b.createdAt) -
                    new Date(a.createdAt);
            });

            machines = machines.slice(0, 100);

            const safeMachines = machines.map(
                removeOwnerSecret
            );

            res.json({
                success: true,
                count: safeMachines.length,
                items: safeMachines
            });

        } catch (error) {
            next(error);
        }
    }
);

/* =====================================
   SUBMIT MACHINE LISTING
===================================== */

app.post(
    "/api/machines",
    requireUser,
    listingLimiter,
    async (req, res, next) => {
        try {
            const body = req.body || {};

            const title = cleanText(
                body.title,
                100
            );

            const category = cleanText(
                body.category,
                50
            ).toLowerCase();

            const location = cleanText(
                body.location,
                100
            );

            const ownerName = cleanText(
                body.ownerName,
                80
            );

            const ownerPhone = normalizePhone(
                body.ownerPhone
            );

            const price = Number(body.price);

            const rateType = cleanText(
                body.rateType,
                20
            );

            const description = cleanText(
                body.description,
                1000
            );

            const model = cleanText(
                body.model,
                100
            );

            const operator = cleanText(
                body.operator,
                50
            );

            const transport = cleanText(
                body.transport,
                50
            );

            const imageUrl = safeImageUrl(
                body.imageUrl
            );

            if (
                !title ||
                !category ||
                !location ||
                !ownerName ||
                !ownerPhone
            ) {
                return res.status(400).json({
                    error: "Please provide all required details."
                });
            }

            if (!allowedCategories.includes(category)) {
                return res.status(400).json({
                    error: "Invalid machine category."
                });
            }

            if (
                !Number.isFinite(price) ||
                price <= 0 ||
                price > 10000000
            ) {
                return res.status(400).json({
                    error: "Please enter a valid rental price."
                });
            }

            if (
                !["day", "week", "month"].includes(rateType)
            ) {
                return res.status(400).json({
                    error: "Invalid rental rate type."
                });
            }

            if (imageUrl === null) {
                return res.status(400).json({
                    error: "Please enter a valid image URL."
                });
            }

            if (body.phoneConsent !== true) {
                return res.status(400).json({
                    error: "Please confirm phone number display consent."
                });
            }

            const listings = await readListings();

            const ownerManageToken =
                createOwnerToken();

            const ownerManageTokenHash =
                hashOwnerToken(ownerManageToken);

            const newListing = {
                id: crypto.randomUUID(),

                title,
                category,
                location,

                price,
                rateType,

                description,
                model,

                operator,
                transport,

                imageUrl,

                ownerName,
                ownerPhone,
                ownerUserId: req.authUser.id,

                ownerManageTokenHash,

                status: "pending",

                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };

            listings.push(newListing);

            await saveListings(listings);

            res.status(201).json({
                success: true,
                message: "Listing submitted for admin approval.",
                listingId: newListing.id,
                ownerManageToken
            });

        } catch (error) {
            next(error);
        }
    }
);

/* =====================================
   CUSTOMER: CREATE DEAL REQUEST
===================================== */

app.post(
    "/api/deals",
    ownerLimiter,
    async (req, res, next) => {
        try {
            const body = req.body || {};
            const machineId = cleanText(body.machineId, 100);
            const customerName = cleanText(body.customerName, 80);
            const customerPhone = normalizePhone(body.customerPhone);
            const rentalUnits = Number(body.rentalUnits);

            if (!machineId || !customerName || !customerPhone) {
                return res.status(400).json({
                    error: "Please enter your name and valid phone number."
                });
            }

            if (!Number.isInteger(rentalUnits) || rentalUnits < 1 || rentalUnits > 365) {
                return res.status(400).json({
                    error: "Rental duration must be between 1 and 365 units."
                });
            }

            const listings = await readListings();
            const machine = listings.find(
                item => item.id === machineId && item.status === "active"
            );

            if (!machine) {
                return res.status(404).json({
                    error: "This machine is no longer available."
                });
            }

            const estimatedAmount = Number(
                (Number(machine.price) * rentalUnits).toFixed(2)
            );

            const { data, error } = await supabase
                .from("machine_deals")
                .insert({
                    machine_id: String(machine.id),
                    machine_title: machine.title,
                    owner_name: machine.ownerName,
                    owner_phone: machine.ownerPhone,
                    owner_user_id: machine.ownerUserId || null,
                    customer_name: customerName,
                    customer_phone: customerPhone,
                    machine_rate: Number(machine.price),
                    rate_type: machine.rateType || "day",
                    rental_units: rentalUnits,
                    estimated_amount: estimatedAmount,
                    commission_rate: 0.10,
                    status: "requested",
                    commission_status: "due"
                })
                .select("id, estimated_amount, rate_type, rental_units")
                .single();

            if (error) {
                throw new Error("Unable to save deal request: " + error.message);
            }

            res.status(201).json({
                success: true,
                message: "Deal request received. MachineSetu will confirm the deal details.",
                dealId: data.id,
                estimatedAmount: Number(data.estimated_amount),
                rateType: data.rate_type,
                rentalUnits: data.rental_units,
                commissionRate: 10
            });
        } catch (error) {
            next(error);
        }
    }
);

/* =====================================
   OWNER: ACCOUNT BUSINESS DASHBOARD
===================================== */
app.get("/api/owner/dashboard", requireUser, ownerLimiter, async (req, res, next) => {
    try {
        const userId = req.authUser.id;
        const [machinesResult, dealsResult] = await Promise.all([
            supabase.from("machines").select("*").eq("owner_user_id", userId).order("created_at", { ascending: false }).limit(500),
            supabase.from("machine_deals").select("*").eq("owner_user_id", userId).order("requested_at", { ascending: false }).limit(500)
        ]);
        if (machinesResult.error) throw new Error("Unable to load your machines: " + machinesResult.error.message);
        if (dealsResult.error) throw new Error("Unable to load your rental history: " + dealsResult.error.message);
        const machines = (machinesResult.data || []).map(databaseRowToListing).map(removeOwnerSecret);
        const deals = dealsResult.data || [];
        const confirmedDeals = deals.filter(deal => deal.status === "confirmed");
        const rentalsByMachine = confirmedDeals.reduce((counts, deal) => {
            const key = String(deal.machine_id);
            counts[key] = (counts[key] || 0) + 1;
            return counts;
        }, {});
        const machinesWithRentalCounts = machines.map(machine => ({
            ...machine,
            rentalCount: rentalsByMachine[String(machine.id)] || 0
        }));
        const stats = {
            totalMachines: machines.length,
            activeListings: machines.filter(machine => machine.status === "active").length,
            rentedMachines: new Set(confirmedDeals.map(deal => String(deal.machine_id))).size,
            totalRentals: confirmedDeals.length,
            pendingRequests: deals.filter(deal => deal.status === "requested").length,
            completedDeals: confirmedDeals.length,
            totalRentalValue: Number(confirmedDeals.reduce((sum, deal) => sum + Number(deal.confirmed_amount || 0), 0).toFixed(2)),
            commissionDue: Number(confirmedDeals.filter(deal => deal.commission_status !== "paid").reduce((sum, deal) => sum + Number(deal.commission_amount || 0), 0).toFixed(2))
        };
        return res.json({ success: true, stats, machines: machinesWithRentalCounts, deals });
    } catch (error) { next(error); }
});

/* =====================================
   OWNER: CLAIM PREVIOUSLY LISTED MACHINE
===================================== */
app.post("/api/owner/claim", requireUser, ownerLimiter, async (req, res, next) => {
    try {
        const listingId = cleanText(req.body?.listingId, 100);
        const ownerToken = typeof req.body?.ownerToken === "string" ? req.body.ownerToken : "";
        if (!listingId || ownerToken.length !== 64) return res.status(400).json({ success: false, error: "A valid listing and owner key are required." });
        const tokenHash = hashOwnerToken(ownerToken);
        const { data, error } = await supabase.from("machines")
            .update({ owner_user_id: req.authUser.id })
            .eq("id", listingId)
            .eq("owner_manage_token_hash", tokenHash)
            .or("owner_user_id.is.null,owner_user_id.eq." + req.authUser.id)
            .select("id")
            .maybeSingle();
        if (error) throw new Error("Unable to link your listing: " + error.message);
        if (!data) return res.status(403).json({ success: false, error: "This listing key is invalid or the machine is linked to another account." });
        return res.json({ success: true, message: "Machine linked to your Google account." });
    } catch (error) { next(error); }
});

/* =====================================
   OWNER: GET OWN LISTING
===================================== */

app.get(
    "/api/owner/listings/:id",
    ownerLimiter,
    requireListingOwner,
    (req, res) => {
        res.json({
            success: true,
            item: removeOwnerSecret(
                req.ownerListing
            )
        });
    }
);

/* =====================================
   OWNER: EDIT OWN LISTING
===================================== */

app.patch(
    "/api/owner/listings/:id",
    ownerLimiter,
    requireListingOwner,
    async (req, res, next) => {
        try {
            const body = req.body || {};
            const listing = req.ownerListing;

            if (listing.status === "rejected") {
                return res.status(403).json({
                    error: "This listing was rejected. Please contact the administrator."
                });
            }

            const title = cleanText(
                body.title,
                100
            );

            const category = cleanText(
                body.category,
                50
            ).toLowerCase();

            const location = cleanText(
                body.location,
                100
            );

            const ownerName = cleanText(
                body.ownerName,
                80
            );

            const ownerPhone = normalizePhone(
                body.ownerPhone
            );

            const price = Number(body.price);

            const rateType = cleanText(
                body.rateType,
                20
            );

            const description = cleanText(
                body.description,
                1000
            );

            const model = cleanText(
                body.model,
                100
            );

            const operator = cleanText(
                body.operator,
                50
            );

            const transport = cleanText(
                body.transport,
                50
            );

            const imageUrl = safeImageUrl(
                body.imageUrl
            );

            if (
                !title ||
                !category ||
                !location ||
                !ownerName ||
                !ownerPhone
            ) {
                return res.status(400).json({
                    error: "Please provide all required details."
                });
            }

            if (!allowedCategories.includes(category)) {
                return res.status(400).json({
                    error: "Invalid machine category."
                });
            }

            if (
                !Number.isFinite(price) ||
                price <= 0 ||
                price > 10000000
            ) {
                return res.status(400).json({
                    error: "Please enter a valid rental price."
                });
            }

            if (
                !["day", "week", "month"].includes(rateType)
            ) {
                return res.status(400).json({
                    error: "Invalid rental rate type."
                });
            }

            if (imageUrl === null) {
                return res.status(400).json({
                    error: "Please enter a valid image URL."
                });
            }

            listing.title = title;
            listing.category = category;
            listing.location = location;

            listing.price = price;
            listing.rateType = rateType;

            listing.description = description;
            listing.model = model;

            listing.operator = operator;
            listing.transport = transport;

            listing.imageUrl = imageUrl;

            listing.ownerName = ownerName;
            listing.ownerPhone = ownerPhone;

            listing.status = "pending";

            listing.updatedAt =
                new Date().toISOString();

            await saveListings(
                req.ownerListings
            );

            res.json({
                success: true,
                message: "Listing updated and submitted for admin approval.",
                item: removeOwnerSecret(listing)
            });

        } catch (error) {
            next(error);
        }
    }
);

/* =====================================
   OWNER: DEACTIVATE OWN LISTING
===================================== */

app.post(
    "/api/owner/listings/:id/deactivate",
    ownerLimiter,
    requireListingOwner,
    async (req, res, next) => {
        try {
            const listing = req.ownerListing;

            if (listing.status === "rejected") {
                return res.status(403).json({
                    error: "Rejected listing cannot be managed."
                });
            }

            listing.status = "inactive";

            listing.updatedAt =
                new Date().toISOString();

            await saveListings(
                req.ownerListings
            );

            res.json({
                success: true,
                message: "Your listing has been deactivated."
            });

        } catch (error) {
            next(error);
        }
    }
);

/* =====================================
   ADMIN LOGIN
===================================== */

app.post(
    "/api/admin/login",
    adminLoginLimiter,
    (req, res) => {
        const configuredPassword =
            process.env.ADMIN_PASSWORD;

        if (!configuredPassword) {
            return res.status(503).json({
                error: "Admin password is not configured. Set ADMIN_PASSWORD in .env."
            });
        }

        const password =
            typeof req.body.password === "string"
                ? req.body.password
                : "";

        if (
            !safePasswordCompare(
                password,
                configuredPassword
            )
        ) {
            return res.status(401).json({
                error: "Incorrect admin password."
            });
        }

        const token = createAdminToken();

        adminSessions.set(token, {
            expiresAt:
                Date.now() + 12 * 60 * 60 * 1000
        });

        res.json({
            success: true,
            token
        });
    }
);

/* =====================================
   ADMIN DEALS AND COMMISSION
===================================== */

app.get(
    "/api/admin/deals",
    requireAdmin,
    async (req, res, next) => {
        try {
            const status = cleanText(req.query.status || "requested", 20);
            let query = supabase
                .from("machine_deals")
                .select("*")
                .order("requested_at", { ascending: false })
                .limit(500);

            if (["requested", "confirmed", "cancelled"].includes(status)) {
                query = query.eq("status", status);
            }

            const { data, error } = await query;
            if (error) {
                throw new Error("Unable to load deals: " + error.message);
            }

            res.json({ success: true, count: data.length, items: data });
        } catch (error) {
            next(error);
        }
    }
);

app.get(
    "/api/admin/commission-summary",
    requireAdmin,
    async (req, res, next) => {
        try {
            const { data, error } = await supabase
                .from("machine_deals")
                .select("confirmed_amount, commission_amount, commission_status")
                .eq("status", "confirmed");

            if (error) {
                throw new Error("Unable to load commission summary: " + error.message);
            }

            const summary = (data || []).reduce((total, deal) => {
                total.confirmedDeals += 1;
                total.dealValue += Number(deal.confirmed_amount || 0);
                total.commissionEarned += Number(deal.commission_amount || 0);
                if (deal.commission_status === "paid") {
                    total.commissionPaid += Number(deal.commission_amount || 0);
                } else {
                    total.commissionDue += Number(deal.commission_amount || 0);
                }
                return total;
            }, {
                confirmedDeals: 0,
                dealValue: 0,
                commissionEarned: 0,
                commissionPaid: 0,
                commissionDue: 0
            });

            Object.keys(summary).forEach(key => {
                if (key !== "confirmedDeals") {
                    summary[key] = Number(summary[key].toFixed(2));
                }
            });

            res.json({ success: true, commissionRate: 10, summary });
        } catch (error) {
            next(error);
        }
    }
);

app.patch(
    "/api/admin/deals/:id",
    requireAdmin,
    async (req, res, next) => {
        try {
            const dealId = cleanText(req.params.id, 100);
            const status = cleanText(req.body.status, 20);
            const adminNote = cleanText(req.body.adminNote || "", 500);

            if (status === "confirmed") {
                if (req.body.ownerCommissionAccepted !== true) {
                    return res.status(400).json({
                        error: "Confirm that the machine owner has explicitly accepted the 10% commission before confirming this deal."
                    });
                }

                const confirmedAmount = Number(req.body.confirmedAmount);
                if (!Number.isFinite(confirmedAmount) || confirmedAmount <= 0 || confirmedAmount > 100000000) {
                    return res.status(400).json({
                        error: "Enter the final agreed deal amount to confirm this deal."
                    });
                }

                const commissionAmount = Number((confirmedAmount * 0.10).toFixed(2));
                const { data, error } = await supabase
                    .from("machine_deals")
                    .update({
                        status: "confirmed",
                        confirmed_amount: confirmedAmount,
                        owner_commission_accepted: true,
                        commission_rate: 0.10,
                        commission_amount: commissionAmount,
                        commission_status: "due",
                        confirmed_at: new Date().toISOString(),
                        admin_note: adminNote || null
                    })
                    .eq("id", dealId)
                    .eq("status", "requested")
                    .select("id, confirmed_amount, commission_amount, commission_status")
                    .maybeSingle();

                if (error) {
                    throw new Error("Unable to confirm deal: " + error.message);
                }
                if (!data) {
                    return res.status(409).json({
                        error: "Deal was already processed or does not exist."
                    });
                }

                return res.json({
                    success: true,
                    message: "Deal confirmed. 10% commission has been added to the amount due.",
                    deal: data
                });
            }

            if (status === "cancelled") {
                const { data, error } = await supabase
                    .from("machine_deals")
                    .update({ status: "cancelled", admin_note: adminNote || null })
                    .eq("id", dealId)
                    .eq("status", "requested")
                    .select("id")
                    .maybeSingle();

                if (error) {
                    throw new Error("Unable to cancel deal: " + error.message);
                }
                if (!data) {
                    return res.status(409).json({
                        error: "Deal was already processed or does not exist."
                    });
                }

                return res.json({ success: true, message: "Deal request cancelled." });
            }

            return res.status(400).json({
                error: "Status must be confirmed or cancelled."
            });
        } catch (error) {
            next(error);
        }
    }
);

app.patch(
    "/api/admin/deals/:id/commission",
    requireAdmin,
    async (req, res, next) => {
        try {
            const dealId = cleanText(req.params.id, 100);
            const { data, error } = await supabase
                .from("machine_deals")
                .update({
                    commission_status: "paid",
                    commission_paid_at: new Date().toISOString()
                })
                .eq("id", dealId)
                .eq("status", "confirmed")
                .eq("commission_status", "due")
                .select("id, commission_amount, commission_status, commission_paid_at")
                .maybeSingle();

            if (error) {
                throw new Error("Unable to mark commission paid: " + error.message);
            }
            if (!data) {
                return res.status(409).json({
                    error: "Commission is already paid or the deal is not confirmed."
                });
            }

            res.json({
                success: true,
                message: "Commission marked as received. Only use this after payment is actually collected.",
                deal: data
            });
        } catch (error) {
            next(error);
        }
    }
);

/* =====================================
   ADMIN LISTINGS
===================================== */

app.get(
    "/api/admin/listings",
    requireAdmin,
    async (req, res, next) => {
        try {
            const listings = await readListings();

            const status = cleanText(
                req.query.status || "pending",
                20
            );

            let result = listings;

            if (allowedStatuses.includes(status)) {
                result = listings.filter(
                    item => item.status === status
                );
            }

            result.sort((a, b) => {
                return new Date(b.createdAt) -
                    new Date(a.createdAt);
            });

            const safeResult = result.map(
                removeOwnerSecret
            );

            res.json({
                success: true,
                count: safeResult.length,
                items: safeResult
            });

        } catch (error) {
            next(error);
        }
    }
);

/* =====================================
   ADMIN UPDATE LISTING STATUS
===================================== */

app.patch(
    "/api/admin/listings/:id",
    requireAdmin,
    async (req, res, next) => {
        try {
            const listingId = cleanText(
                req.params.id,
                100
            );

            const status = cleanText(
                req.body.status,
                20
            );

            if (
                status !== "active" &&
                status !== "rejected" &&
                status !== "inactive"
            ) {
                return res.status(400).json({
                    error: "Status must be active, inactive, or rejected."
                });
            }

            const listings = await readListings();

            const listing = listings.find(
                item => item.id === listingId
            );

            if (!listing) {
                return res.status(404).json({
                    error: "Listing not found."
                });
            }

            listing.status = status;

            listing.updatedAt =
                new Date().toISOString();

            await saveListings(listings);

            let message = "";

            if (status === "active") {
                message = "Listing approved or activated.";
            } else if (status === "inactive") {
                message = "Listing deactivated.";
            } else {
                message = "Listing rejected.";
            }

            res.json({
                success: true,
                message
            });

        } catch (error) {
            next(error);
        }
    }
);

/* =====================================
   STATIC WEBSITE
===================================== */

app.use(express.static(PUBLIC_DIR));

app.get("/admin", (req, res) => {
    res.sendFile(
        path.join(PUBLIC_DIR, "admin.html")
    );
});

app.get("/manage", (req, res) => {
    res.sendFile(
        path.join(PUBLIC_DIR, "manage.html")
    );
});

/* =====================================
   404
===================================== */

app.use((req, res) => {
    if (req.path.startsWith("/api/")) {
        return res.status(404).json({
            error: "API route not found."
        });
    }

    res.status(404).send(
        "Page not found."
    );
});

/* =====================================
   ERROR HANDLER
===================================== */

app.use((error, req, res, next) => {
    console.error(error);

    if (res.headersSent) {
        return next(error);
    }

    res.status(500).json({
        error: "Something went wrong. Please try again."
    });
});

/* =====================================
   START SERVER
===================================== */

initializeDatabase()
    .then(() => {
        app.listen(PORT, () => {
            console.log("----------------------------------");
            console.log("MACHINESETU BACKEND STARTED");
            console.log("Website: http://localhost:" + PORT);
            console.log("Admin:   http://localhost:" + PORT + "/admin");
            console.log("Manage:  http://localhost:" + PORT + "/manage");
            console.log("API:     http://localhost:" + PORT + "/api/status");
            console.log("----------------------------------");
        });
    })
    .catch(error => {
        console.error(
            "Failed to initialize database:",
            error
        );

        process.exit(1);
    });