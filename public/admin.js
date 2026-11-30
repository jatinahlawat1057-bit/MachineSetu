const $ = selector => {
    return document.querySelector(selector);
};

const loginPanel = $("#adminLoginPanel");
const dashboard = $("#adminDashboard");
const adminListings = $("#adminListings");

let adminToken = sessionStorage.getItem(
    "machinesetu_admin_token"
);

/* =====================================
   HELPERS
===================================== */

function escapeHTML(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function formatPrice(value) {
    return Number(value || 0).toLocaleString("en-IN");
}

function showAdminMessage(message) {
    $("#adminMessage").textContent = message;
}

/* =====================================
   API REQUEST
===================================== */

async function adminRequest(url, options = {}) {
    const headers = {
        ...(options.headers || {}),
        "Authorization": "Bearer " + adminToken
    };

    if (options.body) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(url, {
        ...options,
        headers
    });

    const data = await response.json();

    if (response.status === 401) {
        logoutAdmin();

        throw new Error(
            "Admin session expired. Please login again."
        );
    }

    if (!response.ok) {
        throw new Error(
            data.error || "Request failed."
        );
    }

    return data;
}

/* =====================================
   LOGIN
===================================== */

$("#adminLoginForm").addEventListener(
    "submit",
    async event => {
        event.preventDefault();

        const password =
            $("#adminPassword").value;

        $("#loginMessage").textContent =
            "Logging in...";

        try {
            const response = await fetch(
                "/api/admin/login",
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify({
                        password
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || "Login failed."
                );
            }

            adminToken = data.token;

            sessionStorage.setItem(
                "machinesetu_admin_token",
                adminToken
            );

            $("#adminPassword").value = "";

            showDashboard();

            await loadAdminListings();

        } catch (error) {
            $("#loginMessage").textContent =
                error.message;
        }
    }
);

/* =====================================
   SHOW DASHBOARD
===================================== */

function showDashboard() {
    loginPanel.hidden = true;
    dashboard.hidden = false;
}

/* =====================================
   LOGOUT
===================================== */

function logoutAdmin() {
    adminToken = null;

    sessionStorage.removeItem(
        "machinesetu_admin_token"
    );

    dashboard.hidden = true;
    loginPanel.hidden = false;

    adminListings.innerHTML = "";

    $("#loginMessage").textContent =
        "Please login again.";
}

$("#adminLogoutBtn").addEventListener(
    "click",
    logoutAdmin
);

/* =====================================
   LOAD LISTINGS
===================================== */

async function loadAdminListings() {
    adminListings.innerHTML = `
        <div class="loading-card">
            Loading listings...
        </div>
    `;

    showAdminMessage("");

    const status =
        $("#listingStatusFilter").value;

    try {
        const data = await adminRequest(
            "/api/admin/listings?status=" +
            encodeURIComponent(status)
        );

        renderAdminListings(data.items || []);

    } catch (error) {
        showAdminMessage(error.message);

        adminListings.innerHTML = `
            <div class="empty-state">
                Unable to load listings.
            </div>
        `;
    }
}

/* =====================================
   RENDER ADMIN LISTINGS
===================================== */

function renderAdminListings(listings) {
    if (!listings.length) {
        adminListings.innerHTML = `
            <div class="empty-state">
                <h3>No listings found</h3>

                <p>
                    There are no listings in this category.
                </p>
            </div>
        `;

        return;
    }

    adminListings.innerHTML = listings.map(
        listing => {

            const createdDate = listing.createdAt
                ? new Date(
                    listing.createdAt
                ).toLocaleString("en-IN")
                : "Unknown";

            let actions = "";

            /* PENDING LISTING */

            if (listing.status === "pending") {
                actions = `
                    <div class="admin-item-actions">

                        <button
                            class="btn btn-green"
                            data-action="active"
                            data-id="${escapeHTML(listing.id)}"
                        >
                            Approve
                        </button>

                        <button
                            class="btn btn-red"
                            data-action="rejected"
                            data-id="${escapeHTML(listing.id)}"
                        >
                            Reject
                        </button>

                    </div>
                `;
            }

            /* ACTIVE LISTING */

            else if (listing.status === "active") {
                actions = `
                    <div class="admin-item-actions">

                        <button
                            class="btn btn-red"
                            data-action="inactive"
                            data-id="${escapeHTML(listing.id)}"
                        >
                            Deactivate
                        </button>

                    </div>
                `;
            }

            /* INACTIVE LISTING */

            else if (listing.status === "inactive") {
                actions = `
                    <div class="admin-item-actions">

                        <button
                            class="btn btn-green"
                            data-action="active"
                            data-id="${escapeHTML(listing.id)}"
                        >
                            Activate
                        </button>

                    </div>
                `;
            }

            return `
                <article class="admin-item">

                    <h3>
                        ${escapeHTML(listing.title)}
                    </h3>

                    <p>
                        <strong>Owner:</strong>
                        ${escapeHTML(listing.ownerName)}
                    </p>

                    <p>
                        <strong>Phone:</strong>
                        ${escapeHTML(listing.ownerPhone)}
                    </p>

                    <p>
                        <strong>Category:</strong>
                        ${escapeHTML(listing.category)}
                    </p>

                    <p>
                        <strong>Location:</strong>
                        ${escapeHTML(listing.location)}
                    </p>

                    <p>
                        <strong>Price:</strong>
                        ₹${formatPrice(listing.price)}
                        / ${escapeHTML(listing.rateType)}
                    </p>

                    <p>
                        <strong>Model:</strong>
                        ${escapeHTML(
                            listing.model || "Not provided"
                        )}
                    </p>

                    <p>
                        <strong>Operator:</strong>
                        ${escapeHTML(
                            listing.operator || "Not provided"
                        )}
                    </p>

                    <p>
                        <strong>Transport:</strong>
                        ${escapeHTML(
                            listing.transport || "Not provided"
                        )}
                    </p>

                    <p>
                        <strong>Description:</strong>
                        ${escapeHTML(
                            listing.description || "No description"
                        )}
                    </p>

                    <p>
                        <strong>Status:</strong>
                        ${escapeHTML(listing.status)}
                    </p>

                    <p>
                        <strong>Submitted:</strong>
                        ${escapeHTML(createdDate)}
                    </p>

                    ${actions}

                </article>
            `;
        }
    ).join("");

    /* =====================================
       ACTION BUTTON EVENTS
    ===================================== */

    document.querySelectorAll(
        "[data-action]"
    ).forEach(button => {

        button.addEventListener(
            "click",
            () => {
                updateListingStatus(
                    button.dataset.id,
                    button.dataset.action
                );
            }
        );

    });
}

/* =====================================
   UPDATE LISTING STATUS
===================================== */

async function updateListingStatus(
    listingId,
    status
) {
    let confirmMessage = "";
    let successMessage = "";

    if (status === "active") {
        confirmMessage =
            "Activate this machine listing?";

        successMessage =
            "Machine listing activated successfully.";
    }

    else if (status === "inactive") {
        confirmMessage =
            "Deactivate this machine? It will disappear from the public website.";

        successMessage =
            "Machine listing deactivated successfully.";
    }

    else if (status === "rejected") {
        confirmMessage =
            "Reject this machine listing?";

        successMessage =
            "Machine listing rejected.";
    }

    if (!confirm(confirmMessage)) {
        return;
    }

    try {
        await adminRequest(
            "/api/admin/listings/" +
            encodeURIComponent(listingId),
            {
                method: "PATCH",

                body: JSON.stringify({
                    status
                })
            }
        );

        showAdminMessage(successMessage);

        await loadAdminListings();

    } catch (error) {
        showAdminMessage(error.message);
    }
}

/* =====================================
   FILTER & REFRESH
===================================== */

$("#listingStatusFilter").addEventListener(
    "change",
    loadAdminListings
);

$("#refreshListingsBtn").addEventListener(
    "click",
    loadAdminListings
);

/* =====================================
   INITIAL SESSION CHECK
===================================== */

if (adminToken) {
    showDashboard();
    loadAdminListings();
}