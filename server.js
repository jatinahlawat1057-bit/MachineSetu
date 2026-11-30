const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const dotenv = require("dotenv");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

dotenv.config();

const app = express();

const PORT = process.env.PORT || 3000;

const BASE_DIR = __dirname;
const PUBLIC_DIR = path.join(BASE_DIR, "public");
const DATA_DIR = path.join(BASE_DIR, "data");
const LISTINGS_FILE = path.join(DATA_DIR, "listings.json");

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
   DATABASE FILE
===================================== */

async function initializeDatabase() {
    await fs.mkdir(DATA_DIR, {
        recursive: true
    });

    try {
        await fs.access(LISTINGS_FILE);
    } catch {
        await fs.writeFile(
            LISTINGS_FILE,
            JSON.stringify([], null, 2),
            "utf8"
        );
    }
}

async function readListings() {
    const content = await fs.readFile(
        LISTINGS_FILE,
        "utf8"
    );

    const data = JSON.parse(content);

    if (!Array.isArray(data)) {
        throw new Error("Invalid listings database.");
    }

    return data;
}

async function saveListings(listings) {
    const temporaryFile =
        LISTINGS_FILE + "." + process.pid + ".tmp";

    await fs.writeFile(
        temporaryFile,
        JSON.stringify(listings, null, 2),
        "utf8"
    );

    await fs.rename(
        temporaryFile,
        LISTINGS_FILE
    );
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
   STATUS
===================================== */

app.get("/api/status", (req, res) => {
    res.json({
        success: true,
        company: "MachineSetu",
        product: "Industrial Machinery Rental Marketplace",
        version: "1.0.0",
        status: "running"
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

            /*
               Only active machines are visible
               on the public website.
            */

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

            res.json({
                success: true,
                count: machines.length,
                items: machines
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

                status: "pending",

                createdAt: new Date().toISOString()
            };

            listings.push(newListing);

            await saveListings(listings);

            res.status(201).json({
                success: true,
                message: "Listing submitted for admin approval.",
                listingId: newListing.id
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

            res.json({
                success: true,
                count: result.length,
                items: result
            });

        } catch (error) {
            next(error);
        }
    }
);

/* =====================================
   UPDATE LISTING STATUS
   APPROVE / REJECT / ACTIVATE / DEACTIVATE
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

            /*
               Allowed status changes:
               active   = approve or activate
               inactive = deactivate
               rejected = reject
            */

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
            }

            else if (status === "inactive") {
                message = "Listing deactivated.";
            }

            else {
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