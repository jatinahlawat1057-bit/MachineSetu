
const $ = (selector) => {
    return document.querySelector(selector);
};

const machineGrid = $("#machineGrid");
const demoNotice = $("#demoNotice");

let machines = [];
let usingDemoData = false;

const categoryNames = {
    construction: "Construction",
    handling: "Material Handling",
    industrial: "Industrial"
};

const categoryIcons = {
    construction: "🚜",
    handling: "🏗️",
    industrial: "⚙️"
};

/* =====================================
   HELPERS
===================================== */

function escapeHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function formatPrice(value) {
    return Number(value || 0).toLocaleString("en-IN");
}

function showToast(message) {
    const toast = $("#toast");

    if (!toast) {
        alert(message);
        return;
    }

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(showToast.timer);

    showToast.timer = setTimeout(() => {
        toast.classList.remove("show");
    }, 4000);
}

function getRateLabel(rateType) {
    const labels = {
        day: "/ day",
        week: "/ week",
        month: "/ month"
    };

    return labels[rateType] || "/ day";
}

/* =====================================
   FILTERS
===================================== */

function getSearchParams() {
    return {
        q: $("#searchQuery").value.trim(),
        category: $("#searchCategory").value,
        location: $("#searchLocation").value.trim()
    };
}

/* =====================================
   LOAD MACHINES
   Real listings only
===================================== */

async function loadMachines() {
    if (!machineGrid) {
        console.error("Machine grid element not found.");
        return;
    }

    machineGrid.innerHTML = `
        <div class="loading-card">
            Loading machines...
        </div>
    `;

    const params = getSearchParams();

    const queryParams = new URLSearchParams();

    if (params.q) {
        queryParams.set("q", params.q);
    }

    if (params.category) {
        queryParams.set("category", params.category);
    }

    if (params.location) {
        queryParams.set("location", params.location);
    }

    try {
        const response = await fetch(
            "/api/machines?" + queryParams.toString()
        );

        if (!response.ok) {
            throw new Error(
                "Unable to load machine listings."
            );
        }

        const data = await response.json();

        machines = Array.isArray(data.items)
            ? data.items.filter(machine => {
                return machine &&
                    !String(machine.id || "").startsWith("demo-") &&
                    !machine.isDemo;
            })
            : [];

        usingDemoData = false;

        if (demoNotice) {
            demoNotice.classList.add("hidden");
        }

        renderMachines();

    } catch (error) {
        console.error(
            "Machine listing loading error:",
            error
        );

        machines = [];
        usingDemoData = false;

        if (demoNotice) {
            demoNotice.classList.add("hidden");
        }

        machineGrid.innerHTML = `
            <div class="empty-state">
                <h3>Unable to load machines</h3>
                <p>
                    Please check your internet connection
                    and try again.
                </p>

                <button
                    type="button"
                    class="retry-machines-btn"
                    id="retryMachinesBtn"
                >
                    Try Again
                </button>
            </div>
        `;

        const retryButton = $("#retryMachinesBtn");

        if (retryButton) {
            retryButton.addEventListener(
                "click",
                loadMachines
            );
        }
    }
}

/* =====================================
   RENDER MACHINE CARDS
===================================== */

function renderMachines() {
    if (!machineGrid) {
        return;
    }

    if (!machines.length) {
        machineGrid.innerHTML = `
            <div class="empty-state">
                <h3>No machines available yet</h3>

                <p>
                    No approved machine listings were found.
                    Be the first to list your machine on MachineSetu.
                </p>

                <button
                    type="button"
                    id="emptyListMachineBtn"
                >
                    List Your Machine
                </button>
            </div>
        `;

        const listButton = $("#emptyListMachineBtn");

        if (listButton) {
            listButton.addEventListener(
                "click",
                openListingModal
            );
        }

        return;
    }

    machineGrid.innerHTML = machines.map(machine => {
        const category = categoryNames[
            machine.category
        ] || "Equipment";

        const icon = categoryIcons[
            machine.category
        ] || "⚙️";

        const image = machine.imageUrl
            ? `
                <img
                    src="${escapeHTML(machine.imageUrl)}"
                    alt="${escapeHTML(machine.title)}"
                    loading="lazy"
                    referrerpolicy="no-referrer"
                    onerror="this.style.display='none'"
                >
            `
            : `
                <span class="machine-emoji">
                    ${icon}
                </span>
            `;

        return `
            <article class="machine-card">

                <div class="machine-image">

                    <span class="machine-badge">
                        Approved Listing
                    </span>

                    ${image}

                </div>

                <div class="machine-info">

                    <div class="machine-category">
                        ${escapeHTML(category)}
                    </div>

                    <h3>
                        ${escapeHTML(machine.title)}
                    </h3>

                    <div class="machine-location">
                        📍 ${escapeHTML(machine.location)}
                    </div>

                    <div class="machine-specs">

                        <span>
                            ${escapeHTML(
                                machine.model ||
                                "Model on request"
                            )}
                        </span>

                        <span>
                            Operator:
                            ${escapeHTML(
                                machine.operator ||
                                "On request"
                            )}
                        </span>

                        <span>
                            Transport:
                            ${escapeHTML(
                                machine.transport ||
                                "On request"
                            )}
                        </span>

                    </div>

                    <div class="machine-bottom">

                        <div class="machine-price">
                            ₹${formatPrice(machine.price)}

                            <small>
                                ${getRateLabel(machine.rateType)}
                            </small>
                        </div>

                        <button
                            class="machine-contact"
                            data-machine-id="${escapeHTML(machine.id)}"
                            type="button"
                        >
                            WhatsApp Owner
                        </button>

                    </div>

                </div>

            </article>
        `;
    }).join("");

    document.querySelectorAll(
        ".machine-contact"
    ).forEach(button => {
        button.addEventListener("click", () => {
            contactMachineOwner(
                button.dataset.machineId
            );
        });
    });
}

/* =====================================
   CONTACT MACHINE OWNER
===================================== */

async function contactMachineOwner(machineId) {
    const machine = machines.find(item => {
        return String(item.id) === String(machineId);
    });

    if (!machine) {
        showToast("Machine listing not found.");
        return;
    }

    const customerName = window.prompt("Your name:");
    if (customerName === null || !customerName.trim()) return;

    const customerPhoneInput = window.prompt("Your 10-digit mobile number:");
    if (customerPhoneInput === null) return;
    let customerPhone = customerPhoneInput.replace(/\D/g, "");
    if (customerPhone.length === 12 && customerPhone.startsWith("91")) {
        customerPhone = customerPhone.slice(2);
    }
    if (!/^[6-9]\d{9}$/.test(customerPhone)) {
        showToast("Please enter a valid 10-digit Indian mobile number.");
        return;
    }

    const unitsInput = window.prompt(
        "Rental duration in " + (machine.rateType || "day") + " units:",
        "1"
    );
    if (unitsInput === null) return;
    const rentalUnits = Number(unitsInput);
    if (!Number.isInteger(rentalUnits) || rentalUnits < 1 || rentalUnits > 365) {
        showToast("Please enter 1 to 365 rental units.");
        return;
    }

    if (!window.confirm("MachineSetu records a fixed 10% platform commission on the final confirmed deal amount, payable by the machine owner. No booking payment is collected in this request. Continue?")) {
        return;
    }

    try {
        const response = await fetch("/api/deals", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json"
            },
            body: JSON.stringify({
                machineId: String(machine.id),
                customerName: customerName.trim(),
                customerPhone,
                rentalUnits
            })
        });

        const data = await response.json();
        if (!response.ok || !data.success) {
            throw new Error(data.error || "Could not submit deal request.");
        }

        showToast(
            "Deal request #" + data.dealId +
            " recorded. Machine owner pays 10% commission on the final confirmed deal amount."
        );

        const ownerPhone = String(machine.ownerPhone || "").replace(/\D/g, "");
        if (ownerPhone) {
            const whatsappPhone = ownerPhone.length === 10 ? "91" + ownerPhone : ownerPhone;
            const message = encodeURIComponent(
                "Hi, I submitted MachineSetu deal request " + data.dealId +
                " for " + machine.title + ". My name is " + customerName.trim() +
                ". Rental duration: " + rentalUnits + " " + (machine.rateType || "day") +
                " unit(s). Estimated amount: ₹" + Number(data.estimatedAmount).toLocaleString("en-IN") +
                ". Please confirm availability and final terms."
            );

            window.open(
                "https://wa.me/" + whatsappPhone + "?text=" + message,
                "_blank",
                "noopener,noreferrer"
            );
        }
    } catch (error) {
        showToast(error.message || "Unable to submit deal request.");
    }
}

/* =====================================
   CATEGORY FILTER
===================================== */

document.querySelectorAll(
    ".category-card"
).forEach(card => {
    card.addEventListener("click", () => {
        $("#searchCategory").value =
            card.dataset.category;

        loadMachines();

        const machinesSection = $("#machines");

        if (machinesSection) {
            machinesSection.scrollIntoView({
                behavior: "smooth"
            });
        }
    });
});

/* =====================================
   SEARCH FORM
===================================== */

const searchForm = $("#searchForm");

if (searchForm) {
    searchForm.addEventListener(
        "submit",
        event => {
            event.preventDefault();
            loadMachines();
        }
    );
}

/* =====================================
   CLEAR FILTERS
===================================== */

const clearFiltersButton = $("#clearFiltersBtn");

if (clearFiltersButton) {
    clearFiltersButton.addEventListener(
        "click",
        () => {
            $("#searchQuery").value = "";
            $("#searchCategory").value = "";
            $("#searchLocation").value = "";

            loadMachines();
        }
    );
}

/* =====================================
   LISTING MODAL
===================================== */

const listingModal = $("#listingModal");

function openListingModal() {
    if (!listingModal) {
        return;
    }

    listingModal.classList.add("show");
    document.body.style.overflow = "hidden";
}

function closeListingModal() {
    if (!listingModal) {
        return;
    }

    listingModal.classList.remove("show");
    document.body.style.overflow = "";
}

const openListingButton = $("#openListingBtn");

if (openListingButton) {
    openListingButton.addEventListener(
        "click",
        openListingModal
    );
}

const heroListButton = $("#heroListBtn");

if (heroListButton) {
    heroListButton.addEventListener(
        "click",
        openListingModal
    );
}

const ownerListButton = $("#ownerListBtn");

if (ownerListButton) {
    ownerListButton.addEventListener(
        "click",
        openListingModal
    );
}

const footerListButton = $("#footerListBtn");

if (footerListButton) {
    footerListButton.addEventListener(
        "click",
        event => {
            event.preventDefault();
            openListingModal();
        }
    );
}

const closeListingButton = $("#closeListingModal");

if (closeListingButton) {
    closeListingButton.addEventListener(
        "click",
        closeListingModal
    );
}

if (listingModal) {
    listingModal.addEventListener(
        "click",
        event => {
            if (event.target === listingModal) {
                closeListingModal();
            }
        }
    );
}

document.addEventListener(
    "keydown",
    event => {
        if (event.key === "Escape") {
            closeListingModal();
        }
    }
);

/* =====================================
   SUBMIT MACHINE LISTING
===================================== */

const listingForm = $("#listingForm");

if (listingForm) {
    listingForm.addEventListener(
        "submit",
        async event => {
            event.preventDefault();

            const submitButton =
                event.target.querySelector(
                    'button[type="submit"]'
                );

            if (!submitButton) {
                return;
            }

            submitButton.disabled = true;
            submitButton.textContent = "Submitting...";

            const payload = {
                ownerName: $("#ownerName").value.trim(),
                ownerPhone: $("#ownerPhone").value.trim(),

                title: $("#machineTitle").value.trim(),
                category: $("#machineCategory").value,
                location: $("#machineLocation").value.trim(),

                price: Number($("#machinePrice").value),
                rateType: $("#rateType").value,

                model: $("#machineModel").value.trim(),
                operator: $("#machineOperator").value,
                transport: $("#machineTransport").value,

                imageUrl: $("#machineImage").value.trim(),
                description: $("#machineDescription").value.trim(),

                phoneConsent: $("#phoneConsent").checked
            };

            try {
                const response = await fetch(
                    "/api/machines",
                    {
                        method: "POST",

                        headers: {
                            "Content-Type": "application/json"
                        },

                        body: JSON.stringify(payload)
                    }
                );

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(
                        data.error ||
                        "Listing submission failed."
                    );
                }

                if (
                    !data.listingId ||
                    !data.ownerManageToken
                ) {
                    throw new Error(
                        "Listing submitted, but the management link could not be generated. Please contact the administrator."
                    );
                }

                const manageLink =
                    window.location.origin +
                    "/manage.html#" +
                    encodeURIComponent(data.listingId) +
                    "." +
                    encodeURIComponent(data.ownerManageToken);

                window.prompt(
                    "Listing submitted successfully!\n\n" +
                    "Your listing will appear after admin approval.\n\n" +
                    "IMPORTANT: Save this private Manage Listing link.\n" +
                    "Anyone with this link can manage your listing.\n\n" +
                    "Copy and save this link:",
                    manageLink
                );

                showToast(
                    "Listing submitted successfully. Save your Manage Listing link."
                );

                listingForm.reset();

                closeListingModal();

            } catch (error) {
                showToast(
                    error.message ||
                    "Unable to submit listing. Please try again."
                );

            } finally {
                submitButton.disabled = false;
                submitButton.textContent = "Submit Listing";
            }
        }
    );
}

/* =====================================
   FOOTER YEAR
===================================== */

const yearElement = $("#year");

if (yearElement) {
    yearElement.textContent =
        new Date().getFullYear();
}

/* =====================================
   INITIAL LOAD
===================================== */

loadMachines();