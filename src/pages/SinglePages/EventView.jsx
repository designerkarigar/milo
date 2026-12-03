import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  CContainer,
  CRow,
  CCol,
  CCard,
  CCardBody,
  CCardHeader,
  CForm,
  CFormInput,
  CFormLabel,
  CInputGroup,
  CFormTextarea,
  CButton,
  CButtonGroup,
} from "@coreui/react";
import {
  uploadEvent,
  updateEvent,
  deleteEvent,
  getEventById,
} from "../../utils/Functions/Events/events";
import { FadeLoader } from "react-spinners";

const EventView = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const eventId = params.get("id");

  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    time: "",
    date: "",
    place: "",
    ticketPrice: "",
    coverImage: "",
    description: "",
    organizer: "",
    contactPerson: "",
    contactDeails: "",
  });

  useEffect(() => {
    if (!eventId || eventId === "0") return undefined;
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await getEventById(eventId);
        if (active) setFormData(res);
      } catch (err) {
        if (active) alert(err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [eventId]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prevData) => ({
      ...prevData,
      [name]: value,
    }));
  };

  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    const reader = new FileReader();
    await reader.readAsDataURL(file);
    let base64String = "";

    reader.onloadend = () => {
      base64String = reader.result.replace("data:", "").replace(/^.+,/, "");
      console.log(base64String);

      setFormData((prevData) => ({
        ...prevData,
        coverImage: base64String,
      }));
    };
  };

  const handleSubmit = async (e) => {
    if (eventId === "0") {
      try {
        await uploadEvent(formData);
        alert("Event created successfully");
        navigate("/dashboard/portal_events");
      } catch (error) {
        alert(error);
      }
    } else {
      try {
        await updateEvent(formData, eventId);
        alert("Event updated successfully");
        navigate("/dashboard/portal_events");
      } catch (err) {
        alert(err);
      }
    }
  };

  const handleEventDelete = async () => {
    try {
      await deleteEvent(formData.uid);
      navigate("/dashboard/portal_events");
    } catch (err) {
      alert(err);
    }
  };

  if (loading) {
    return (
      <CContainer
        fluid
        className="d-flex justify-content-center align-items-center"
        style={{ height: "80vh" }}
      >
        <FadeLoader color="#00a3da" />
      </CContainer>
    );
  }

  return (
    <CContainer fluid>
      <CRow className="justify-content-center">
        <CCol xs="12" md="12">
          <CCard>
            <CCardHeader>Create Event</CCardHeader>
            <CCardBody>
              <CForm onSubmit={handleSubmit}>
                <CInputGroup className="mb-3 display-flex flex-column">
                  <CFormLabel htmlFor="ev-name">Name</CFormLabel>
                  <CFormInput
                    id="ev-name"
                    type="text"
                    name="name"
                    value={formData?.name}
                    onChange={handleInputChange}
                    className="w-100"
                    required="true"
                  />
                </CInputGroup>
                <CInputGroup className="mb-3 display-flex flex-column">
                  <CFormLabel htmlFor="ev-date">Date</CFormLabel>
                  <CFormInput
                    id="ev-date"
                    type="date"
                    name="date"
                    value={formData?.date}
                    onChange={handleInputChange}
                    className="w-100"
                    required="true"
                  />
                </CInputGroup>
                <CInputGroup className="mb-3 display-flex flex-column">
                  <CFormLabel htmlFor="ev-city">City</CFormLabel>
                  <CFormInput
                    id="ev-city"
                    type="text"
                    name="place"
                    value={formData?.place}
                    onChange={handleInputChange}
                    className="w-100"
                    required="true"
                  />
                </CInputGroup>
                <CInputGroup className="mb-3 display-flex flex-column">
                  <CFormLabel htmlFor="ev-time">Time</CFormLabel>
                  <CFormInput
                    id="ev-time"
                    type="time"
                    name="time"
                    value={formData?.time}
                    onChange={handleInputChange}
                    className="w-100"
                    required="true"
                  />
                </CInputGroup>
                <CInputGroup className="mb-3 display-flex flex-column">
                  <CFormLabel htmlFor="ev-price">Price</CFormLabel>
                  <CFormInput
                    id="ev-price"
                    type="text"
                    name="ticketPrice"
                    value={formData?.ticketPrice}
                    onChange={handleInputChange}
                    className="w-100"
                    required="true"
                  />
                </CInputGroup>
                <CInputGroup className="mb-3 display-flex flex-column">
                  <CFormLabel htmlFor="ev-upload-image">Upload Image</CFormLabel>
                  <CFormInput
                    id="ev-upload-image"
                    type="file"
                    onChange={handleImageChange}
                    className="w-100"
                  />
                </CInputGroup>
                <CInputGroup className="mb-3 display-flex flex-column">
                  <CFormLabel htmlFor="ev-description">Description</CFormLabel>
                  <CFormTextarea
                    id="ev-description"
                    name="description"
                    value={formData?.description}
                    onChange={handleInputChange}
                    className="w-100"
                    style={{ height: "300px" }}
                    required="true"
                  />
                </CInputGroup>
                <CInputGroup className="mb-3 display-flex flex-column">
                  <CFormLabel htmlFor="ev-organizer">Organizer</CFormLabel>
                  <CFormInput
                    id="ev-organizer"
                    type="text"
                    name="organizer"
                    value={formData?.organizer}
                    onChange={handleInputChange}
                    className="w-100"
                  />
                </CInputGroup>
                <CInputGroup className="mb-3 display-flex flex-column">
                  <CFormLabel htmlFor="ev-contact-person">Contact Person</CFormLabel>
                  <CFormInput
                    id="ev-contact-person"
                    type="text"
                    onChange={handleInputChange}
                    name="contactPerson"
                    value={formData?.contactPerson}
                    className="w-100"
                  />
                </CInputGroup>
                <CInputGroup className="mb-3 display-flex flex-column">
                  <CFormLabel htmlFor="ev-contact-details">Contact Details</CFormLabel>
                  <CFormInput
                    id="ev-contact-details"
                    type="text"
                    onChange={handleInputChange}
                    name="contactDetails"
                    value={formData?.contactDetails}
                    className="w-100"
                  />
                </CInputGroup>

                <CInputGroup className="mb-3 w-100 ">
                  <CButtonGroup>
                    <CButton
                      color="primary"
                      variant="outline"
                      onClick={() => handleSubmit()}
                    >
                      Save
                    </CButton>
                    <CButton
                      color="primary"
                      variant="outline"
                      onClick={() => {
                        handleEventDelete(formData.uid);
                      }}
                    >
                      Delete
                    </CButton>
                  </CButtonGroup>
                </CInputGroup>
              </CForm>
            </CCardBody>
          </CCard>
        </CCol>
      </CRow>
    </CContainer>
  );
};

export default EventView;
