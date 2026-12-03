const $ = selector => {
    return document.querySelector(selector);
};

const loginPanel = $("#adminLoginPanel");
const dashboard = $("#adminDashboard");
const adminListings = $("#adminListings");
const adminDeals = $("#adminDeals");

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
            await loadAdminDeals();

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
    if (adminDeals) adminDeals.innerHTML = "";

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
   DEALS & COMMISSION
===================================== */

function money(value) {
    return "₹" + Number(value || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

async function loadCommissionSummary() {
    const target = $("#commissionSummary");
    if (!target) return;

    try {
        const data = await adminRequest("/api/admin/commission-summary");
        const s = data.summary || {};
        target.innerHTML = [
            ["Confirmed deal value", money(s.dealValue)],
            ["10% commission earned", money(s.commissionEarned)],
            ["Commission received", money(s.commissionPaid)],
            ["Commission outstanding", money(s.commissionDue)]
        ].map(([label, value]) => `
            <div class="commission-stat">
                <span>${escapeHTML(label)}</span>
                <strong>${escapeHTML(value)}</strong>
            </div>
        `).join("");
    } catch (error) {
        target.textContent = error.message;
    }
}

async function loadAdminDeals() {
    if (!adminDeals) return;
    adminDeals.innerHTML = '<div class="loading-card">Loading deal requests...</div>';
    $("#dealAdminMessage").textContent = "";

    try {
        const status = $("#dealStatusFilter").value;
        const data = await adminRequest("/api/admin/deals?status=" + encodeURIComponent(status));
        renderAdminDeals(data.items || []);
        await loadCommissionSummary();
    } catch (error) {
        $("#dealAdminMessage").textContent = error.message;
        adminDeals.innerHTML = '<div class="empty-state">Unable to load deal requests. If the database migration has not been run, apply supabase/commission-system.sql in Supabase SQL Editor.</div>';
    }
}

function renderAdminDeals(deals) {
    if (!deals.length) {
        adminDeals.innerHTML = '<div class="empty-state"><h3>No deal requests</h3><p>New customer requests will appear here.</p></div>';
        return;
    }

    adminDeals.innerHTML = deals.map(deal => {
        const requested = deal.requested_at ? new Date(deal.requested_at).toLocaleString("en-IN") : "—";
        const confirmed = deal.confirmed_at ? new Date(deal.confirmed_at).toLocaleString("en-IN") : "—";
        let actions = "";

        if (deal.status === "requested") {
            actions = `
                <div class="deal-action-row">
                    <button class="btn btn-green" data-deal-action="confirm" data-id="${escapeHTML(deal.id)}">Confirm deal &amp; add 10%</button>
                    <button class="btn btn-red" data-deal-action="cancel" data-id="${escapeHTML(deal.id)}">Cancel request</button>
                </div>`;
        } else if (deal.status === "confirmed" && deal.commission_status === "due") {
            actions = `
                <div class="deal-action-row">
                    <button class="btn btn-green" data-deal-action="paid" data-id="${escapeHTML(deal.id)}">Mark commission received</button>
                </div>
                <p><small>Only mark received after the 10% commission payment is actually collected.</small></p>`;
        }

        return `
            <article class="admin-item">
                <h3>${escapeHTML(deal.machine_title)}</h3>
                <span class="deal-status-pill">${escapeHTML(deal.status)}</span>
                <p><strong>Customer:</strong> ${escapeHTML(deal.customer_name)} · ${escapeHTML(deal.customer_phone)}</p>
                <p><strong>Machine owner:</strong> ${escapeHTML(deal.owner_name)} · ${escapeHTML(deal.owner_phone)}</p>
                <p><strong>Rental:</strong> ${escapeHTML(deal.rental_units)} ${escapeHTML(deal.rate_type)} unit(s) at ${money(deal.machine_rate)} / ${escapeHTML(deal.rate_type)}</p>
                <p><strong>Estimated amount:</strong> ${money(deal.estimated_amount)}</p>
                ${deal.status === "confirmed" ? `
                    <p><strong>Final agreed amount:</strong> ${money(deal.confirmed_amount)}</p>
                    <p><strong>10% commission:</strong> ${money(deal.commission_amount)} · ${escapeHTML(deal.commission_status)}</p>
                    <p><strong>Confirmed:</strong> ${escapeHTML(confirmed)}</p>
                ` : ""}
                <p><strong>Requested:</strong> ${escapeHTML(requested)}</p>
                ${deal.admin_note ? `<p><strong>Admin note:</strong> ${escapeHTML(deal.admin_note)}</p>` : ""}
                ${actions}
            </article>
        `;
    }).join("");

    document.querySelectorAll("[data-deal-action]").forEach(button => {
        button.addEventListener("click", () => processDealAction(button.dataset.id, button.dataset.dealAction));
    });
}

async function processDealAction(dealId, action) {
    try {
        if (action === "confirm") {
            const amountText = window.prompt("Enter the final agreed total rental amount (₹). 10% commission is calculated from this amount:");
            if (amountText === null) return;
            const amount = Number(amountText);
            if (!Number.isFinite(amount) || amount <= 0) {
                alert("Please enter a valid final deal amount.");
                return;
            }
            const confirmText = `Confirm deal amount ₹${amount.toLocaleString("en-IN")}? Your 10% commission will be ₹${(amount * 0.10).toLocaleString("en-IN")}. Confirm only if the customer and owner agreed the deal and the owner explicitly accepted the 10% commission.`;
            if (!confirm(confirmText)) return;

            const result = await adminRequest("/api/admin/deals/" + encodeURIComponent(dealId), {
                method: "PATCH",
                body: JSON.stringify({
                    status: "confirmed",
                    confirmedAmount: amount,
                    ownerCommissionAccepted: true
                })
            });
            $("#dealAdminMessage").textContent = result.message || "Deal confirmed.";
        } else if (action === "cancel") {
            if (!confirm("Cancel this deal request?")) return;
            const result = await adminRequest("/api/admin/deals/" + encodeURIComponent(dealId), {
                method: "PATCH",
                body: JSON.stringify({ status: "cancelled" })
            });
            $("#dealAdminMessage").textContent = result.message || "Deal cancelled.";
        } else if (action === "paid") {
            if (!confirm("Have you actually received the 10% commission payment? Only mark paid if funds have been received.")) return;
            const result = await adminRequest("/api/admin/deals/" + encodeURIComponent(dealId) + "/commission", {
                method: "PATCH",
                body: JSON.stringify({})
            });
            $("#dealAdminMessage").textContent = result.message || "Commission marked received.";
        }

        await loadAdminDeals();
    } catch (error) {
        $("#dealAdminMessage").textContent = error.message;
    }
}

$("#dealStatusFilter").addEventListener("change", loadAdminDeals);
$("#refreshDealsBtn").addEventListener("click", loadAdminDeals);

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
    loadAdminDeals();
}